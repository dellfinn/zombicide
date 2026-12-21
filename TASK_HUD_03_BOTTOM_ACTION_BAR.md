# TASK_HUD_03 — Barra Tática Inferior Unificada (`ActionBar`, `EquipmentCardArt`, `EndTurnButton`)

## 1. Contexto e Objetivo

Refatorar a barra inferior completa (`ActionBar`, `EquipmentCardArt` e `EndTurnButton`) para ficar **visualmente idêntica** à referência `references/ui/crops/ref-bottom-bar.png` (recorte de `references/ui/hud-base-bg3.jpg`).

- Leia `AGENTS.md` antes de começar.
- Abra e inspecione visualmente `references/ui/crops/ref-bottom-bar.png` e `references/ui/hud-base-bg3.jpg` antes de escrever código.
- **NÃO mexa** em arquivos não relacionados em andamento no repositório.
- **Zero `lucide-react`**: use apenas `apps/web/src/visual/icons` ou assets customizados em `apps/web/src/visual/ui/assets/bottom/`.

## 2. Contrato Compartilhado (4 Agentes Paralelos)

- As interfaces em `apps/web/src/visual/hud/types.ts` e `apps/web/src/visual/hud/actionShortcuts.ts` são **somente leitura** neste ciclo.
- Preserve **todos os atalhos de teclado** (`M`, `A`, `B`, `P`, `T`, `F`, `I`, `Enter`) e os callbacks `onIntent` / `onSelectItem`.
- Preserve 100% dos testes existentes (`node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`).
- O botão `MOCHILA` continua abrindo o `OrnatePopover` acima dele com clique direto para equipar itens (e adicione o ícone de troca `⇄` no canto superior direito de cada slot da mochila para combinar com `ref-top-objective-backpack.png`).

## 3. Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/hud/ActionBar.tsx`
- `apps/web/src/visual/hud/ActionBar.module.css`
- `apps/web/src/visual/hud/EquipmentCardArt.tsx`
- `apps/web/src/visual/ui/EndTurnButton.tsx`
- Novos assets em `apps/web/src/visual/ui/assets/bottom/*` (PNG/WebP/SVG — gerados com **Nano Banana**, **Blender** ou **SVG esculpido** com fundo transparente)

**PROIBIDO tocar:**

- `PartyTurnRail.*`, `SurvivorPips.tsx`, `MissionStatusHud.*`, `GameHudLayout.*`, `OrnateFrame.tsx`, `OrnatePopover.tsx`, `EventOverlays.tsx`, `uiKit.module.css`, `CombatResultBanner.*`, `EventLogPanel.*`, `GameTable3D.tsx`, `types.ts`.

## 4. Requisitos Visuais Detalhados (Comparar com `references/ui/crops/ref-bottom-bar.png`)

1. **Chassi Esculpido em Bronze com Abas Elevadas (NÃO uma caixa retangular plana)**:
   - Remova o wrapper retangular plano atual (`OrnateFrame` genérico). Construa o chassi da barra inferior com:
     - **Abas chanfradas elevadas** (`MÃO ESQ.`, `MÃO DIR.`) projetando-se acima dos dois primeiros slots de equipamento
     - **Asas/ornamentos de bronze escuro** nas extremidades esquerda e direita
     - Moldura metálica escura chanfrada separando a seção de Equipamentos da seção de Ações
2. **Slots de Equipamento (`MÃO ESQ.`, `MÃO DIR.`, `ARMADURA`)**:
   - Aumente a área visual da arte de cada equipamento (espada curta diagonal metálica, escudo de madeira com aro de ferro, cota de malha medieval) — gere ilustrações pintadas/esculpidas de alta qualidade com fundo transparente (Nano Banana ou Blender) em `assets/bottom/` e integre em `EquipmentCardArt.tsx`.
   - Dentro do slot: nome em maiúsculas nítido na base da arte; abaixo do slot, faixa escura de stats com ícones compactos (`Alc`, `Dados`, `Prec`, `Dano` ou `4+ ARMADURA`). Para o 3º slot, posicione o rótulo `ARMADURA` na base do slot exatamente como `BODY ARMOR` na referência.
3. **Trilha de Perigo 4 Cores Integrada ao Topo + Medalhão Flutuante `XP: N`**:
   - Integre a barra 4 cores (`AZUL 0–6` | `AMARELO 7–18` | `LARANJA 19–42` | `VERMELHO 43+`) diretamente na borda superior chanfrada acima dos botões de ação (sem o texto extra `"TRILHA DE PERIGO"` ocupando espaço vertical).
   - Acima da barra, posicione o **escudo/tag pontudo `XP: N`** flutuando dinamicamente sobre a posição exata do XP atual!
4. **Botões de Ação Esculpidos com Rótulo _Abaixo_ do Quadrado**:
   - Cada botão (`MOVER`, `ATACAR`, `BUSCAR`, `PORTA`, `TROCAR`, `FAROL`, `MOCHILA (x/5)`) deve ser um **quadrado chanfrado em bronze escuro** contendo apenas o **ícone dourado em relevo** (bota, espadas cruzadas, lupa, porta aberta, aperto de mãos, trompa/farol, mochila) e a **tecla de atalho** (`M`, `A`, `B`, `P`, `T`, `F`, `I`) em um quadradinho sobreposto no canto superior direito.
   - O **texto do rótulo** (`MOVER`, `ATACAR`, `MOCHILA (0/3)`, etc.) fica **embaixo da moldura quadrada**, exatamente como na referência — nunca espremido dentro do botão!
5. **Medalhão Circular Dourado `ENCERRAR TURNO` com Relevo de Dragão**:
   - O botão `EndTurnButton` deve ser **maior que a altura da barra** (quebrando o contorno superior/inferior), com aro dourado luminoso, relevo lateral de dragão/filigrana em bronze (gerado como asset PNG/WebP transparente de alta definição em `assets/bottom/end-turn-medallion.webp`), e texto **`ENCERRAR` / `TURNO`** perfeitamente centralizado **dentro** do círculo dourado **sem vazar para fora da borda**!

## 5. Verificação Obrigatória (Loop Visual via Chrome CDP na porta 9222)

1. Rode `export PATH="/opt/homebrew/bin:$PATH" && npm run build`.
2. Rode `export PATH="/opt/homebrew/bin:$PATH" && node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`.
3. **O Google Chrome já está aberto fora do sandbox na porta `9222`** (NÃO tente usar `chromium.launch` em `/Applications/Google Chrome.app`, pois dá `spawn EPERM`). Conecte via Playwright CDP abrindo sua própria aba:
   ```js
   const browser = await chromium.connectOverCDP("http://localhost:9222");
   const page = await browser.contexts()[0].newPage();
   await page.setViewportSize({ width: 1600, height: 960 });
   await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
   // capture o print em /tmp/hud-task-03.png e feche apenas a sua aba com `await page.close()` (NUNCA feche o browser!)
   ```
4. Inspecione `/tmp/hud-task-03.png` com `view_file` lado a lado com `references/ui/crops/ref-bottom-bar.png`. Itere até ficar visualmente fiel à referência.
5. Não rode `git push`.
