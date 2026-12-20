# Prompts de Execução Paralela — Correção Visual de Equipamentos 3D, Sockets e Animações Modulares

> **Execução 100% paralela em uma única onda (4 sessões simultâneas, zero conflitos de arquivo)**:
> - **Task 01:** Proporções e conectividade geométrica de armas corpo a corpo, escudo e armaduras (`previews/equipamentos/` — 10 GLBs).
> - **Task 02:** Proporções e conectividade geométrica de arcos, bestas (incluindo correção das cordas flutuantes da `besta-orc`), pergaminhos e itens (`previews/equipamentos/` — 16 GLBs).
> - **Task 03:** Calibração real de sockets (`RightHand`/`LeftHand`), escala e orientação contra os rigs reais dos 6 heróis (`apps/web/src/visual/equipment/`).
> - **Task 04:** Ajuste de poses/animações modulares por postura nos 6 heróis e validação visual antes/depois via `@Playwright` (`previews/animacoes/{hero}.glb` + `previews/qa-visual/`).
> - Após concluir todas as 4 branches (`feat/visual-fix-01..04`), consolidar na `main` e rodar `node --test` + `npm run build -w @vigilia/web` + checagem visual final no Debug Studio.

### Task 01 - Correção Visual e Geométrica (Corpo a Corpo, Escudo e Armaduras)

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_VISUAL_FIX_01_MELEE_DEFENSE_MODELS.md no root do repositório. Crie um git worktree dedicado na branch feat/visual-fix-01-melee-defense-models usando o MCP @Git, inspecione as cartas em references/cards/clean/equipment/, ajuste proporções/escala/conectividade dos 10 GLBs de corpo a corpo, escudo e armaduras, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 02 - Correção Visual e Geométrica (Arcos, Bestas, Pergaminhos e Itens)

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_VISUAL_FIX_02_RANGED_MAGIC_ITEMS_MODELS.md no root do repositório. Crie um git worktree dedicado na branch feat/visual-fix-02-ranged-magic-items-models usando o MCP @Git, inspecione as cartas em references/cards/clean/equipment/, corrija especialmente os anéis de corda flutuantes e lâminas exageradas da besta-orc.glb e calibre os 16 GLBs de arcos, bestas, pergaminhos e itens, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 03 - Calibração Real de Sockets, Orientação e Escala nos 6 Heróis

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_VISUAL_FIX_03_SOCKETS_AND_CALIBRATION.md no root do repositório. Crie um git worktree dedicado na branch feat/visual-fix-03-sockets-and-calibration usando o MCP @Git, inspecione os eixos locais reais de RightHand e LeftHand nos 6 heróis, recalibre positionOffset/rotationOffset/scale em attachmentConfig.ts e proteja contra escala não unitária em attachEquipment.ts, adicione testes matemáticos de orientação em socketOrientation.test.ts, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 04 - Ajuste de Poses/Animações dos 6 Heróis e Auditoria Visual via Playwright

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_VISUAL_FIX_04_HERO_ANIMS_AND_VISUAL_QA.md no root do repositório. Crie um git worktree dedicado na branch feat/visual-fix-04-hero-anims-and-visual-qa usando o MCP @Git, preserve intactos os 12 GLBs de zumbis e necromante, capture screenshots antes/depois via @Playwright em aba própria (browser_tabs) em http://localhost:5173/?studio=1, corrija as poses e movimentos dos braços/mãos/tronco para cada postura em build_hero_modular_animations.mjs, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````
