# TASK_HUD_04 — Popover da Mochila, Frames 9-Slice, Overlays Animados e Combate/Log

## 1. Contexto e Objetivo

Elevar o acabamento visual dos componentes compartilhados (`OrnatePopover`, `OrnateFrame`, `EventOverlays`, `uiKit.module.css`), do `CombatResultBanner` e do `EventLogPanel` para ficarem **visualmente idênticos** ao `BACKPACK [2/3]` de `references/ui/crops/ref-top-objective-backpack.png` e aos 8 keyframes de `references/ui/states/01-spawn-normal.jpg` até `08-armor-roll-shield.jpg`.

- Leia `AGENTS.md` antes de começar.
- Abra e inspecione visualmente `references/ui/crops/ref-top-objective-backpack.png` (canto inferior direito: `BACKPACK [2/3]`) e as 8 imagens em `references/ui/states/*.jpg`.
- **NÃO mexa** em arquivos não relacionados em andamento no repositório.
- **Zero `lucide-react`**: use apenas `apps/web/src/visual/icons` ou assets customizados em `apps/web/src/visual/ui/assets/overlays/`.

## 2. Contrato Compartilhado (4 Agentes Paralelos)

- Mantenha 100% de compatibilidade retroativa nas props exportadas de `OrnatePopover`, `OrnateFrame`, `EventOverlays` e `CombatResultBanner` (toda nova prop deve ser opcional com default seguro).
- Preserve 100% dos testes existentes (`node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`).

## 3. Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/ui/OrnatePopover.tsx`
- `apps/web/src/visual/ui/OrnateFrame.tsx`
- `apps/web/src/visual/ui/EventOverlays.tsx`
- `apps/web/src/visual/ui/uiKit.module.css`
- `apps/web/src/visual/hud/CombatResultBanner.tsx`
- `apps/web/src/visual/hud/CombatResultBanner.module.css`
- `apps/web/src/visual/hud/EventLogPanel.module.css`
- Novos assets em `apps/web/src/visual/ui/assets/overlays/*` (PNG/WebP/SVG)

**PROIBIDO tocar:**

- `PartyTurnRail.*`, `SurvivorPips.tsx`, `MissionStatusHud.*`, `GameHudLayout.*`, `ActionBar.*`, `EquipmentCardArt.tsx`, `EndTurnButton.tsx`, `GameTable3D.tsx`, `types.ts`.

## 4. Requisitos Visuais Detalhados

1. **`OrnatePopover` igual ao `BACKPACK [2/3]` e `CLOVIS — SKILLS`**:
   - Adicione cantos ornamentais dourados em filigrana (SVG/PNG nítido nos 4 cantos), fundo marrom-obsidiana fosco com textura sutil, título serifado centralizado com linha dourada fina abaixo e suporte a prop opcional `pointer?: 'none' | 'left' | 'bottom'` (seta triangular integrada na borda inferior/esquerda).
2. **`OrnateFrame` com acabamento esculpido real**:
   - Aprimore o contraste metálico, sombra interna e textura de obsidiana/pergaminho em `uiKit.module.css` para eliminar aparência "plana/quadrada".
3. **`CombatResultBanner` fiel a `references/ui/states/07-combat-dice-roll.jpg`**:
   - Dados com sombreamento 3D realista (marfim/dourado incandescente para `ACERTO` e pedra escura opaca para `ERRO`), selos `ACERTO`/`ERRO` sobre cada dado e fita inferior escura com o resumo (`ARMA · ACERTOS · +XP`).
4. **8 Overlays Animados (`EventOverlays.tsx`) fiéis a `references/ui/states/01..08*.jpg`**:
   - Aprimore visualmente os cartões de Spawn Normal, Double Spawn (`×2`), Extra Activation, Necromancer (aura violeta/esmeralda), Busca de Equipamento (carta em pergaminho envelhecido), Armadilha `AAAHH!!` (carta rasgada/carmesim com tremor), Dados de Combate e Rolagem de Armadura com Escudo (`Reroll with Shield`).
5. **`EventLogPanel.module.css`**:
   - Refine a pílula minimizada (`REGISTRO · VER TUDO`) e o painel expandido no canto inferior esquerdo com estética bronze/obsidiana discreta e elegante.

## 5. Verificação Obrigatória (Loop Visual via Chrome CDP na porta 9222)

1. Rode `export PATH="/opt/homebrew/bin:$PATH" && npm run build`.
2. Rode `export PATH="/opt/homebrew/bin:$PATH" && node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`.
3. **O Google Chrome já está aberto fora do sandbox na porta `9222`** (NÃO tente usar `chromium.launch` em `/Applications/Google Chrome.app`, pois dá `spawn EPERM`). Conecte via Playwright CDP abrindo sua própria aba:
   ```js
   const browser = await chromium.connectOverCDP("http://localhost:9222");
   const page = await browser.contexts()[0].newPage();
   await page.setViewportSize({ width: 1600, height: 960 });
   await page.goto("http://localhost:5173/preview-ui-kit.html", { waitUntil: "networkidle" });
   // capture o print em /tmp/hud-task-04.png e feche apenas a sua aba com `await page.close()` (NUNCA feche o browser!)
   ```
4. Inspecione `/tmp/hud-task-04.png` com `view_file` lado a lado com `references/ui/crops/ref-top-objective-backpack.png e references/ui/states/*.jpg`. Itere até ficar visualmente fiel à referência.
5. Não rode `git push`.
