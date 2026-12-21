# TASK_HUD_02 — Barra de Iniciativa Superior, Objetivo e Fix de Sobreposição de Áudio

## 1. Contexto e Objetivo

Refatorar a barra central superior (`MissionStatusHud`), o rastreador de objetivo no canto superior direito (`ObjectiveTrackerHud`) e corrigir a sobreposição do controle de áudio no `GameTable3D.tsx` para ficar **visualmente idêntico** à referência `references/ui/crops/ref-top-objective-backpack.png` (recorte de `references/ui/hud-base-bg3.jpg`).

- Leia `AGENTS.md` antes de começar.
- Abra e inspecione visualmente `references/ui/crops/ref-top-objective-backpack.png` e `references/ui/hud-base-bg3.jpg` antes de escrever código.
- **NÃO mexa** em arquivos não relacionados em andamento no repositório (como `Dice3DCanvas.tsx`, `BoardToken3D.tsx`, etc.).
- **Zero `lucide-react`**: use apenas `apps/web/src/visual/icons` ou assets customizados em `apps/web/src/visual/ui/assets/top/`.

## 2. Contrato Compartilhado (4 Agentes Paralelos)

- As interfaces em `apps/web/src/visual/hud/types.ts` e os formatters em `apps/web/src/visual/hud/formatters.ts` são **somente leitura** neste ciclo.
- Preserve 100% dos testes existentes (`node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`).
- Cada agente valida seu componente via **iteração real com screenshot no navegador** comparando lado a lado com `references/ui/crops/ref-top-objective-backpack.png`.

## 3. Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/hud/MissionStatusHud.tsx`
- `apps/web/src/visual/hud/MissionStatusHud.module.css`
- `apps/web/src/visual/hud/GameHudLayout.module.css`
- `apps/web/src/GameTable3D.tsx` (**APENAS** para mover o bloco `.audioControls` para fora do canto superior direito — colocando um botão compacto de áudio dentro do `topLeftSlot` ao lado do botão de Menu — sem tocar na cena 3D nem em outros slots!)
- Novos assets em `apps/web/src/visual/ui/assets/top/*` (PNG/WebP/SVG)

**PROIBIDO tocar:**

- `PartyTurnRail.*`, `SurvivorPips.tsx`, `ActionBar.*`, `EquipmentCardArt.tsx`, `EndTurnButton.tsx`, `OrnateFrame.tsx`, `OrnatePopover.tsx`, `EventOverlays.tsx`, `uiKit.module.css`, `CombatResultBanner.*`, `EventLogPanel.*`, `types.ts`.

## 4. Requisitos Visuais Detalhados (Comparar com `references/ui/crops/ref-top-objective-backpack.png`)

1. **Moldura Heráldica Gótica na Barra de Iniciativa (Topo Central)**:
   - Substitua a caixa retangular simples por uma **moldura heráldica esculpida em bronze** (usando Nano Banana / asset PNG/WebP transparente ou SVG de alta fidelidade) com:
     - Pontas/asas ornamentais laterais (esquerda e direita)
     - Diamante/joia dourada centralizada no topo da moldura
     - Faixa/fita inferior chanfrada (`PERIGO DA MESA: {NÍVEL} · RODADA {N}`) integrada à base da moldura
2. **Retratos de Iniciativa + Micro-barra de Vida + Caveira Zumbi**:
   - Cada retrato de sobrevivente deve ter enquadramento focado no rosto/busto e uma **micro-barra de vida vermelha** na base interna do retrato (proporcional a `health / maxHealth`).
   - O sobrevivente com turno ativo recebe borda dourada brilhante + **chevron dourado (`^`) brilhante** apontando para cima na base do retrato.
   - O último slot da fila exibe uma **caveira zumbi pintada/esculpida em fundo carmesim** (não apenas um ícone flat pequeno).
3. **Rastreador de Objetivo Minimalista no Topo Direito (`ObjectiveTrackerHud`)**:
   - Remova a caixa escura pesada atual! Na referência, o bloco de objetivo é **sem caixa fechada**: apenas um degradê escuro sutil ancorado à direita, delimitado em cima e embaixo por **duas linhas douradas finíssimas** que desvanecem para a esquerda.
   - À esquerda do texto: ponto de exclamação dourado brilhante (`!`), eyebrow `OBJETIVO:`, título principal em maiúsculas branco/creme de alto contraste, e linha com checkbox quadrado limpo.
   - Mantenha o acesso à ficha (`Ficha`) discreto e alinhado abaixo da linha dourada inferior, sem poluir o bloco principal.
4. **Correção da Sobreposição do Áudio (`GameTable3D.tsx`)**:
   - Na captura atual, `"Ativar áudio"` está cortado atrás do bloco de objetivo no canto superior direito. Mova o controle de áudio para o `topLeftSlot` (ao lado do botão de Menu, em formato compacto e medieval) para liberar 100% o canto superior direito.

## 5. Verificação Obrigatória (Loop Visual via Chrome CDP na porta 9222)

1. Rode `export PATH="/opt/homebrew/bin:$PATH" && npm run build`.
2. Rode `export PATH="/opt/homebrew/bin:$PATH" && node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`.
3. **O Google Chrome já está aberto fora do sandbox na porta `9222`** (NÃO tente usar `chromium.launch` em `/Applications/Google Chrome.app`, pois dá `spawn EPERM`). Conecte via Playwright CDP abrindo sua própria aba:
   ```js
   const browser = await chromium.connectOverCDP("http://localhost:9222");
   const page = await browser.contexts()[0].newPage();
   await page.setViewportSize({ width: 1600, height: 960 });
   await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
   // capture o print em /tmp/hud-task-02.png e feche apenas a sua aba com `await page.close()` (NUNCA feche o browser!)
   ```
4. Inspecione `/tmp/hud-task-02.png` com `view_file` lado a lado com `references/ui/crops/ref-top-objective-backpack.png`. Itere até ficar visualmente fiel à referência.
5. Não rode `git push`.
