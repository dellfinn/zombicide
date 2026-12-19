# Referências Visuais de UI & HUD (`Zombicide: Black Plague`)

Mockups visuais aprovados no estilo medieval sombrio (inspiração *Baldur's Gate 3*) adaptados às regras oficiais de *Zombicide: Black Plague*. Todos os componentes e overlays correspondentes já estão implementados em `apps/web/src/visual/ui/`.

## Layout Base do HUD

| Arquivo | Descrição | Componentes correspondentes |
| :--- | :--- | :--- |
| `hud-base-bg3.jpg` | HUD principal com retratos à esquerda (3 de vida, PA, ícones de skills), tooltip de habilidades por nível, barra de iniciativa + *Table Danger* no topo, objetivo à direita, barra inferior (Mão Esquerda, Mão Direita, Armadura, trilha 0–43 XP, ações, Mochila e botão circular *End Turn*). | `OrnateFrame`, `OrnateButton`, `EndTurnButton`, `OrnatePopover`, `HealthPips`, `ActionPips`, `DangerBadge`, `DangerTrackBar` |

## Estados Animados & Overlays (`states/`)

| Arquivo | Estado / Mecânica | Componente em `apps/web/src/visual/ui/` |
| :--- | :--- | :--- |
| `states/01-spawn-normal.jpg` | Compra de carta de Spawn padrão destacando o nível atual da mesa. | `SpawnCardOverlay` |
| `states/02-spawn-double.jpg` | *Double Spawn* (`×2` / `×4`) transferindo a compra dupla para a próxima zona de spawn. | `SpawnCardOverlay` (`multiplier={2}`) |
| `states/03-extra-activation.jpg` | Banner de *Extra Activation* destacando no tabuleiro todos os zumbis do tipo ativado. | `ExtraActivationBanner` |
| `states/04-spawn-necromancer.jpg` | Entrada do *Necromancer* com aura arcana, nova zona de spawn e carta bônus de escolta. | `NecromancerSpawnOverlay` |
| `states/05-search-equipment.jpg` | Revelação de carta de equipamento na ação de Busca (*Equipar na Mão*, *Guardar na Mochila*, *Descartar*). | `SearchRevealOverlay` |
| `states/06-search-aaahh-trap.jpg` | Carta armadilha `AAAHH!!` na Busca com emboscada imediata (`+1 Walker`). | `SearchRevealOverlay` (`isTrapAaahh`) |
| `states/07-combat-dice-roll.jpg` | Rolagem de dados de combate com distinção visual de acertos (*HIT*), falhas (*MISS*) e `+XP`. | `CombatDiceOverlay` |
| `states/08-armor-roll-shield.jpg` | Rolagem de Armadura contra ataque zumbi com opção de rerrolar usando Escudo (*Reroll with Shield*). | `ArmorRollOverlay` |
