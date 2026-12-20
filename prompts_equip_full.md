# Prompts de Execução Paralela — Modelagem 3D Completa de Equipamentos, Animações por Armamento e Seletor Debug

> **Execução 100% paralela em uma única onda (5 sessões simultâneas, zero conflitos de arquivo)**:
> - Tasks 01 e 02: Modelagem 3D modular independente de todos os equipamentos da caixa base (`previews/equipamentos/*.glb`).
> - Task 03: Animações dedicadas por armamento para os 6 heróis (`previews/animacoes/*.glb` + `visual/animations/`).
> - Task 04: Manifesto/registro de assets, sockets e comandos puros de debug no motor (`packages/engine/singleplayer/`).
> - Task 05: Seletor completo de armas/equipamentos e botão de preview de animação no Debug Studio 3D e no Debug Loop 3D.
> - Após concluir todas as 5 branches (`feat/equip-full-01..05`), consolidar na `main` e rodar `npm run build` + `node --test` global uma única vez.

### Task 01 - Modelagem 3D Independente (Corpo a Corpo, Escudo e Armaduras)

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_EQUIP_FULL_01_MELEE_SHIELDS_3D.md no root do repositório. Crie um git worktree dedicado na branch feat/equip-full-01-melee-shields-3d usando o MCP @Git, inspecione as cartas oficiais em references/cards/clean/equipment/, modele de forma 100% independente os 10 GLBs de corpo a corpo, escudo e armaduras (incluindo espada-longa.glb), adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 02 - Modelagem 3D Independente (Arcos, Bestas, Pergaminhos e Itens)

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_EQUIP_FULL_02_RANGED_MAGIC_ITEMS_3D.md no root do repositório. Crie um git worktree dedicado na branch feat/equip-full-02-ranged-magic-items-3d usando o MCP @Git, inspecione as cartas oficiais em references/cards/clean/equipment/, modele de forma 100% independente os 16 GLBs de arcos, bestas (incluindo besta-de-mao dupla, besta-de-repeticao com carregador e besta-orc com laminas), pergaminhos (pergaminho-feitico e pergaminho-encantamento), tocha e bilis-de-dragao em ceramica com corda, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 03 - Animações Dedicadas por Armamento para os 6 Heróis

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_EQUIP_FULL_03_WEAPON_ANIMATIONS.md no root do repositório. Crie um git worktree dedicado na branch feat/equip-full-03-weapon-animations usando o MCP @Git, preserve intactos todos os 12 GLBs de zumbis e necromante, gere animações dedicadas por armamento para os 6 heróis, atualize apps/web/src/visual/animations/ com resolução por armamento e fallback seguro, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 04 - Manifesto, Sockets e Comandos Debug de Equipamentos no Motor

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_EQUIP_FULL_04_REGISTRY_SOCKETS_ENGINE_DEBUG.md no root do repositório. Crie um git worktree dedicado na branch feat/equip-full-04-registry-sockets-engine-debug usando o MCP @Git, respeite a pureza de packages/engine/, registre espada-longa, pergaminho-feitico e pergaminho-encantamento no manifesto/registry/sockets, implemente debugEquipSurvivorItem e listDebugEquipmentCatalog em packages/engine/singleplayer/debugEquipment.ts, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 05 - Seletor Completo de Armas e Preview de Animação no Modo Debug

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_EQUIP_FULL_05_DEBUG_UI_SELECTOR.md no root do repositório. Crie um git worktree dedicado na branch feat/equip-full-05-debug-ui-selector usando o MCP @Git, adicione o seletor completo de equipamentos e o botão de testar animação da arma no Debug Studio 3D e no DebugDirectorDrawer, adicione testes de regressão, valide visualmente via @Playwright em aba própria (browser_tabs) em http://localhost:5173/?studio=1, rode node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````
