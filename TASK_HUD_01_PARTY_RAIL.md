# TASK_HUD_01 — Coluna Esquerda de Sobreviventes (`PartyTurnRail` + `SurvivorPips`)

## 1. Contexto e Objetivo

Refatorar a coluna esquerda da HUD (`PartyTurnRail` e `SurvivorPips`) para ficar **visualmente idêntica** à referência `references/ui/crops/ref-party-rail.png` (recorte de `references/ui/hud-base-bg3.jpg`).

- Leia `AGENTS.md` antes de começar.
- Abra e inspecione visualmente `references/ui/crops/ref-party-rail.png` e `references/ui/hud-base-bg3.jpg` antes de escrever código.
- **NÃO mexa** em arquivos não relacionados em andamento no repositório (como `Dice3DCanvas.tsx`, `BoardToken3D.tsx`, `GltfPieceModel.tsx`, etc.).
- **Zero `lucide-react`**: use apenas `apps/web/src/visual/icons` ou assets customizados em `apps/web/src/visual/ui/assets/party/`.

## 2. Contrato Compartilhado (4 Agentes Paralelos)

- As interfaces em `apps/web/src/visual/hud/types.ts` e os formatters em `apps/web/src/visual/hud/formatters.ts` são **somente leitura** neste ciclo (não altere assinaturas exportadas).
- Todos os 4 agentes preservam 100% dos testes existentes (`node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`).
- Cada agente é responsável pelo próprio visual via **iteração real com screenshot no navegador** (`npm run dev -w @vigilia/web` + Playwright/browser) comparando lado a lado com o crop de referência até eliminar discrepâncias.

## 3. Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/hud/PartyTurnRail.tsx`
- `apps/web/src/visual/hud/PartyTurnRail.module.css`
- `apps/web/src/visual/ui/SurvivorPips.tsx` (apenas `HealthPips` e `ActionPips`; preserve `DangerBadge` e `DangerTrackBar` sem quebrar exports)
- Novos assets em `apps/web/src/visual/ui/assets/party/*` (PNG/WebP/SVG)

**PROIBIDO tocar:**

- `MissionStatusHud.*`, `GameHudLayout.*`, `ActionBar.*`, `EquipmentCardArt.tsx`, `EndTurnButton.tsx`, `OrnateFrame.tsx`, `OrnatePopover.tsx`, `EventOverlays.tsx`, `uiKit.module.css`, `CombatResultBanner.*`, `EventLogPanel.*`, `GameTable3D.tsx`, `types.ts`.

## 4. Requisitos Visuais Detalhados (Comparar com `references/ui/crops/ref-party-rail.png`)

1. **Sem cartão retangular escuro ao redor de cada personagem**:
   - Remova a caixa retangular com borda ao redor de cada linha (`memberRow`). Na referência, o retrato esculpido e os indicadores flutuam diretamente sobre o fundo escuro com uma sombra/vinheta sutil.
2. **Moldura Gótica de Bronze Esculpido no Retrato**:
   - Gere um asset de moldura gótica de bronze com fundo transparente (usando **Nano Banana / geração de imagem** baseada em `references/ui/crops/ref-party-rail.png` com remoção de fundo em PNG/WebP, ou **SVG de alta precisão** com ornamentos superiores em ponta/finial e volutas laterais).
   - Ajuste o enquadramento dos retratos (`object-fit: cover; object-position: center 15%`) para focar no rosto/busto do sobrevivente, com brilho dourado apenas no sobrevivente ativo/selecionado.
3. **Medalhões sobrepostos na moldura**:
   - **Canto inferior esquerdo**: círculo de bronze com borda dupla e o número da ordem (`1`, `2`, `3`, `4`...) em fonte serifada.
   - **Centro inferior**: **diamante rotacionado (45°)** com borda dourada e preenchimento na cor do nível de perigo (`azul`, `amarelo`, `laranja`, `vermelho`) exibindo o nível/XP (ou ícone de caveira se derrotado).
4. **3 Corações Vermelhos Reais (`HealthPips`)**:
   - Substitua os quadrados/losangos vermelhos atuais por **corações vermelhos 3D sombreados com contorno metálico dourado/escuro** (cheios com brilho especular e vazios em metal escuro fosco), idênticos aos 3 corações da referência.
5. **Diamantes Cianos Facetados (`ActionPips`)**:
   - Renderize gemas losangulares cianas facetadas com brilho interno azul-claro para PA disponível e soquete escuro opaco para PA gasto.
6. **Ícones de Habilidades + Tooltip Flutuante (`{NOME} — HABILIDADES`)**:
   - Abaixo dos diamantes de PA, exiba quadrados coloridos (azul, amarelo, laranja, vermelho) com ícones medievais legíveis e alto contraste.
   - No hover/focus, exiba o tooltip flutuante com **seta triangular apontando para a esquerda**, cantos dourados em filigrana, linha divisória dourada fina sob o título e bolinhas esféricas brilhantes coloridas por faixa de perigo.

## 5. Verificação Obrigatória (Loop Visual via Chrome CDP na porta 9222)

1. Rode `export PATH="/opt/homebrew/bin:$PATH" && npm run build`.
2. Rode `export PATH="/opt/homebrew/bin:$PATH" && node --test apps/web/src/visual/hud/tests/hud.test.ts apps/web/src/visual/ui/tests/uiKit.test.ts`.
3. **O Google Chrome já está aberto fora do sandbox na porta `9222`** (NÃO tente usar `chromium.launch` em `/Applications/Google Chrome.app`, pois dá `spawn EPERM`). Conecte via Playwright CDP abrindo sua própria aba:
   ```js
   const browser = await chromium.connectOverCDP("http://localhost:9222");
   const page = await browser.contexts()[0].newPage();
   await page.setViewportSize({ width: 1600, height: 960 });
   await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
   // capture o print em /tmp/hud-task-01.png e feche apenas a sua aba com `await page.close()` (NUNCA feche o browser!)
   ```
4. Inspecione `/tmp/hud-task-01.png` com `view_file` lado a lado com `references/ui/crops/ref-party-rail.png`. Itere até ficar visualmente fiel à referência.
5. Não rode `git push`.
