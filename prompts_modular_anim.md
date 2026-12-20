# Prompts de Execução Paralela — Sistema Modular de Equipamentos e Animações dos Heróis

> **Ordem sugerida**:
> - **Onda 1 (100% paralela, zero conflitos)**: Tasks 01, 02 e 03.
> - **Onda 2 (ou paralela com contrato estrutural + verificação pós-merge)**: Task 04.
> - Após concluir todas, consolide as branches (`feat/modular-anim-01..04`) e rode `npm run build` + `node --test` global uma única vez.

### Task 01 - Pipeline Modular de Modelos Limpos e Animações dos Heróis

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_MODULAR_ANIM_01_ASSETS_HERO_PIPELINE.md no root do repositório. Crie um git worktree dedicado na branch feat/modular-anim-01-hero-assets usando o MCP @Git, preserve intactos todos os 12 GLBs de animação dos zumbis/necromante, remova armas fixas dos 6 heróis, construa o pipeline modular individual de animações por postura, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 02 - Controlador de Animação Orientado a Postura (EquipmentStance)

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_MODULAR_ANIM_02_STANCE_CONTROLLER.md no root do repositório. Crie um git worktree dedicado na branch feat/modular-anim-02-stance-controller usando o MCP @Git, respeite estritamente o escopo em apps/web/src/visual/animations/, implemente EquipmentStance + resolveEquipmentStance + setStance com fallback seguro para zumbis, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 03 - Sistema Modular de Sockets e Acoplamento de Equipamentos

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_MODULAR_ANIM_03_EQUIPMENT_SOCKETS.md no root do repositório. Crie um git worktree dedicado na branch feat/modular-anim-03-equipment-sockets usando o MCP @Git, respeite estritamente o escopo em apps/web/src/visual/equipment/, implemente resolveEquipmentLoadout com alocação inteligente de mãos (RightHand/LeftHand sem sobreposição), espelhamento de mão esquerda e overrides por postura, adicione testes de regressão, valide com node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````

### Task 04 - Integração de Posturas e Equipamentos nos Sobreviventes e Debug Studio 3D

````markdown
Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_MODULAR_ANIM_04_SURVIVORS_STUDIO_INTEGRATION.md no root do repositório. Crie um git worktree dedicado na branch feat/modular-anim-04-survivors-studio usando o MCP @Git, respeite estritamente o escopo em apps/web/src/visual/survivors/ e apps/web/src/visual/studio/, integre a troca dinâmica de postura e equipamentos sem recarregar o corpo do personagem, adicione testes de regressão, valide visualmente via @Playwright em aba própria (browser_tabs) no Debug Studio 3D, rode node --test e npm run build -w @vigilia/web e faça commit em Conventional Commits sem merge na main.
````
