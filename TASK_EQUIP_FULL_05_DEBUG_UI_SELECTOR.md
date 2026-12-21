# TASK 05 — Seletor Completo de Armas/Equipamentos e Preview de Animações no Modo Debug

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/studio/README.md` (se existir) / `apps/web/src/visual/studio/DebugStudio.tsx` e `DebugDirectorDrawer.tsx` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para inspecionar referências, `@desktop-commander` para build/testes e `@Playwright` (em aba própria via `browser_tabs`, Chrome headless porta `9222`) para validação visual em `http://localhost:5173` com `npm run dev` ativo.
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/equip-full-05-debug-ui-selector` (nunca dê `git checkout` simultaneamente na árvore principal).
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, valide com `node --test`, `npm run build -w @vigilia/web` e `@Playwright` (screenshots no Debug Studio e no Debug Loop 3D), e faça commit em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (Shared Contract — Idêntico nas 5 Frentes)

### 1. Equipamentos Disponíveis no Seletor Debug

Todos os equipamentos modelados de forma independente na caixa base:

- **Corpo a corpo**: `adaga`, `espada-curta`, `espada`, `espada-longa`, `machado`, `machado-duplo`, `martelo`
- **Arcos & Bestas**: `arco-curto`, `arco-longo`, `besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`
- **Magia & Encantamentos**: `pergaminho-feitico`, `pergaminho-encantamento`, `pergaminho`, `grimorio`, `grimorio-azul`
- **Defesa & Itens**: `escudo`, `tocha`, `bilis-de-dragao`, `armadura-de-couro`, `cota-de-malha`, `armadura-de-placas`
  _(Nota de isolamento entre branches: trate novos IDs como `espada-longa`, `pergaminho-feitico` e `pergaminho-encantamento` com fallback seguro caso o GLB ou o helper do motor da Task 04 ainda não tenha sido mesclado nesta branch, garantindo build limpo isolado.)_

### 2. Integração com Animação por Armamento

- Ao selecionar qualquer arma/equipamento no Debug Studio 3D ou no Debug Loop 3D:
  - Atualiza os equipamentos montados nos ossos (`RightHand` / `LeftHand`) sem recarregar a malha do personagem.
  - Atualiza automaticamente a postura (`EquipmentStance`) e oferece botão **"Testar Animação da Arma"** que executa imediatamente o clipe de ataque/conjuração correspondente ao armamento equipado.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `apps/web/src/visual/studio/studioCatalog.ts`
- `apps/web/src/visual/studio/DebugStudio.tsx`
- `apps/web/src/visual/studio/StudioViewport3D.tsx`
- `apps/web/src/visual/studio/DebugDirectorDrawer.tsx`
- `apps/web/src/visual/studio/tests/debugEquipmentSelector.test.ts`

### PROIBIDO tocar

- `previews/*`, `tools/*` (Tasks 01, 02 e 03)
- `apps/web/src/visual/animations/*` (Task 03)
- `apps/web/src/visual/assets/*`, `apps/web/src/visual/equipment/*`, `packages/engine/*` (Task 04)
- `apps/web/src/main.tsx`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`

## Requisitos Detalhados

1. **Debug Studio 3D (`studioCatalog.ts`, `DebugStudio.tsx`, `StudioViewport3D.tsx`)**:
   - Expandir `STUDIO_EQUIPMENT_OPTIONS` com **categorias** (`Corpo a corpo`, `Arcos & Bestas`, `Magia & Pergaminhos`, `Escudo & Itens`) cobrindo todos os equipamentos da caixa base.
   - Expandir `STUDIO_LOADOUT_PRESETS` com presets completos: `Desarmado`, `Espada`, `Espada + Escudo`, `Espada Longa`, `Adagas Duplas`, `Machado`, `Martelo`, `Arco Curto`, `Arco Longo`, `Besta`, `Besta de Mão`, `Besta de Repetição`, `Besta Orc`, `Feitiço (Pergaminho)`, `Tocha + Bile`.
   - Adicionar botão **"Testar Animação da Arma"** no card `Equipamentos (Ossos)` que seleciona automaticamente o clipe de ataque/magia do armamento ativo e reinicia a reprodução.
2. **Debug Loop 3D no Tabuleiro (`DebugDirectorDrawer.tsx`)**:
   - Na aba `Tabuleiro 3D` (ou nova seção destacada `Arsenal / Armas`), permitir selecionar um sobrevivente + qualquer arma/escudo/item da caixa base para equipar diretamente no herói em cena no tabuleiro 3D (e limpar mãos), refletindo imediatamente a arma no modelo 3D e sua postura.
3. **Testes de Regressão e Validação Visual**:
   - Criar `apps/web/src/visual/studio/tests/debugEquipmentSelector.test.ts` verificando cobertura completa do catálogo de equipamentos no Debug Studio, presets válidos e mapeamento de animação de teste por armamento.
   - Abrir `http://localhost:5173/?studio=1` via `@Playwright` em aba própria (`browser_tabs`), trocar entre pelo menos 4 presets de armas diferentes em 2 heróis distintos e confirmar zero erros de console/página.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/studio/tests/debugEquipmentSelector.test.ts
npm run build -w @vigilia/web
```
