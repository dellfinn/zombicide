# TASK_REFACTOR_AB_03 — Decomposição do `StudioViewport3D.tsx` e Modularização do `DebugStudio.module.css`

## 1. Contexto

- **Repositório:** `/Volumes/SSD/Projects/zombicide` (base `main` em `d2ed7d2`, working tree limpo — o rig de 15 ossos/equipamentos já foi consolidado em `3f1916a`).
- **Leia antes de alterar qualquer código:** `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/studio/README.md` (se existir).
- **Objetivo da onda Tier A+B:** Zerar os arquivos restantes de maior retorno × menor risco no motor e no frontend em 5 frentes paralelas disjuntas, preparando o repositório para o merge limpo e ataque exclusivo ao **Tier C (`apps/web/src/GameTable3D.tsx`)** na etapa seguinte.
- **MCPs obrigatórios:** `@Git` para Git local, `@codebase-memory-mcp` para rastrear chamadas/impacto, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, com `npm run dev` ativo em `http://localhost:5173`) para validação visual do Debug Studio 3D.
- **Worktree dedicado:** Crie e trabalhe em um `git worktree` próprio na branch `feat/refactor-ab-03-web-studio-viewport` (nunca dê `git checkout` na árvore principal).

## 2. Contrato Compartilhado (Entre os 5 Agentes)

1. **Zero quebra de contrato público:** Preservar 100% dos exports de `apps/web/src/visual/studio/StudioViewport3D.tsx` (`StudioViewport3D`, `StudioViewport3DProps`, `StudioQaBridge` e `window.__studioQaBridge` / contrato de QA visual) e 100% dos nomes de classes CSS exportados por `DebugStudio.module.css`.
2. **Integridade do pipeline QA 3D:** `scripts/capture-hand-qa.mjs` e `tests/visual-equipment-qa.spec.ts` dependem da bridge do viewport (`getInfo`, `seekFraction`, `focusHand`). Preserve integralmente essa API no `window`.
3. **Sem sobreposição entre frentes:**
   - **Agente 01:** `packages/engine/engine.ts`, `packages/engine/internal/`, `packages/engine/combat/`, `packages/engine/inventory/`.
   - **Agente 02:** `packages/engine/scenarios/`, `packages/engine/characters/`, `packages/engine/spawning/`.
   - **Agente 03 (você):** `apps/web/src/visual/studio/`.
   - **Agente 04:** `apps/web/src/visual/lobby/`.
   - **Agente 05:** `apps/web/src/visual/hud/`, `apps/web/src/GameSettingsModal.tsx`, `apps/web/src/settings/`, `apps/web/src/main.tsx`, `apps/web/src/app/`.
4. **Tier C intocado:** Nenhum agente altera `apps/web/src/GameTable3D.tsx`, `apps/web/src/visual/equipment/`, `apps/server/`, `packages/engine/` ou `package.json`.
5. **Padrão de qualidade (`oxlint` + `oxfmt`):** Todo código entregue deve passar com **zero erros e zero warnings** em `npm run check`.

## 3. Propriedade Exclusiva de Arquivos

### Permitido editar / criar

- `apps/web/src/visual/studio/StudioViewport3D.tsx`
- Novos submódulos em `apps/web/src/visual/studio/viewport/`
- `apps/web/src/visual/studio/DebugStudio.module.css` e novos parciais em `apps/web/src/visual/studio/styles/` (se modularizado via `@import` preservando exatamente o contrato CSS Module)
- `apps/web/src/visual/studio/tests/` (novos testes de regressão)

### PROIBIDO tocar

- `apps/web/src/visual/equipment/**` (rig/sockets/hand grip já estabilizados)
- `apps/web/src/GameTable3D.tsx`, `apps/web/src/main.tsx`, `apps/web/src/visual/lobby/**`, `apps/web/src/visual/hud/**`
- Qualquer arquivo em `packages/engine/**`, `apps/server/**`, `previews/**`, `scripts/**` ou `package.json`.

## 4. Requisitos Detalhados de Refatoração

### 4.1 `apps/web/src/visual/studio/StudioViewport3D.tsx` (821 LOC → shell fino + submódulos em `viewport/`)

- Extrair as responsabilidades claramente delimitadas encontradas no arquivo:
  1. `viewport/types.ts`: `StudioQaBridge`, `StudioViewport3DProps` e declaração global `Window`.
  2. `viewport/modelMetrics.ts`: `hasWireframe`, `applyWireframeToScene`, `collectModelMetrics` (funções puras testáveis sem DOM/Canvas).
  3. `viewport/StudioLights.tsx`: componente `StudioLights`.
  4. `viewport/CameraRig.tsx`: componente `CameraRig`.
  5. `viewport/StudioCanvasErrorBoundary.tsx`: `StudioCanvasErrorBoundary`.
  6. `viewport/studioQaBridge.ts`: extração limpa das operações da bridge (`getInfo`, `seekFraction`, `focusHand`) e registro/cleanup em `window`.
  7. `viewport/StudioCharacterStage.tsx` (e opcionalmente `viewport/useStudioGltfLoader.ts`): separar o carregamento assíncrono do GLTF + binding de equipamentos/animações do JSX do palco 3D, evitando re-renders desnecessários e garantindo `dispose` limpo ao trocar de modelo/preset.
- Manter `StudioViewport3D.tsx` enxuto (~80–120 LOC) compondo `StudioCanvasErrorBoundary` + `<Canvas>` + `StudioLights` + `CameraRig` + `StudioCharacterStage` e re-exportando todos os tipos públicos.

### 4.2 `apps/web/src/visual/studio/DebugStudio.module.css` (782 LOC)

- Organizar o CSS em parciais temáticos sob `apps/web/src/visual/studio/styles/` (ex.: layout/shell, sidebar/controls, viewport/hud, responsive) importados por `DebugStudio.module.css`, preservando **100% dos nomes de classes** sem regressão visual.
- Verificar que o Vite build empacota corretamente o CSS Module sem warnings.

### 4.3 Testes de Regressão e Validação Visual

- Adicionar testes unitários em `apps/web/src/visual/studio/tests/` cobrindo `modelMetrics` (`hasWireframe`, `applyWireframeToScene`, `collectModelMetrics`), contrato da `studioQaBridge` e integridade dos exports de `StudioViewport3D.tsx`.
- Validar visualmente o Debug Studio 3D em `http://localhost:5173/?mode=studio` (ou rota equivalente do Studio) usando `@Playwright` em aba própria (`browser_tabs`), conferindo ausência de erros de console e renderização correta de personagem + equipamento + troca de animação.

## 5. Verificação Obrigatória

Sempre prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm run build -w @vigilia/web
npm run check
node --test \
  apps/web/src/visual/studio/tests/debugEquipmentSelector.test.ts \
  apps/web/src/visual/studio/tests/debugStudioRefactor.test.ts \
  apps/web/src/visual/studio/tests/modularEquipmentStance.test.ts \
  apps/web/src/visual/studio/tests/roundEventChoreography.test.ts \
  apps/web/src/visual/studio/tests/roundEventPresentation.test.ts \
  apps/web/src/visual/studio/tests/studioCatalog.test.ts
```

Finalize commitando via `@Git` em Conventional Commits (ex.: `refactor(web-studio): decompose StudioViewport3D and modularize DebugStudio CSS`), sem merge na `main` e sem push.
