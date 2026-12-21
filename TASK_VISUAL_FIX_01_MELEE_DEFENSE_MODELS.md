# TASK 01 — Correção Visual e Geométrica: Armas Corpo a Corpo, Escudo e Armaduras 3D

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `previews/equipamentos/README.md` antes de começar.
- Use `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para inspecionar referências e `@desktop-commander` para build/testes.
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/visual-fix-01-melee-defense-models` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere os 12 GLBs de zumbis/necromante nem faça merge automático na `main`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Inspecione as cartas oficiais correspondentes em `references/cards/clean/equipment/{melee,shields,armor}/` antes de ajustar cada modelo.

## Problema Identificado na Auditoria Visual

Os modelos procedurais iniciais em `tools/blender-equipment/build_all_equipment.mjs` ficaram com proporções exageradas, silhuetas simplificadas e detalhes geométricos desconectados/desproporcionais em relação aos 6 heróis (`samson` 1.37m até `silas` 1.92m).

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

1. **Unidades e escala real em metros (coerentes com os heróis de `1.37m`–`1.92m`)**:
   - `adaga`: comprimento total `0.32m–0.40m`
   - `espada-curta`: comprimento total `0.58m–0.68m`
   - `espada`: comprimento total `0.82m–0.92m`
   - `espada-longa`: comprimento total `1.08m–1.20m`
   - `machado`: comprimento total `0.68m–0.78m`
   - `martelo`: comprimento total `0.65m–0.75m`
   - `escudo`: diâmetro `0.52m–0.60m`, espessura total `< 0.08m`
   - Armaduras (`armadura-de-couro`, `cota-de-malha`, `armadura-de-placas`): centradas no torso (`~0.42m–0.50m` largura, `~0.48m–0.56m` altura)
2. **Convenção obrigatória de origem e orientação**:
   - Armas corpo a corpo: origem `(0, 0, 0)` no **centro da empunhadura**, lâmina/cabeça apontando para **`+Y`**, gume/largura principal em `X`, espessura em `Z`.
   - Escudo (`escudo`): origem `(0, 0, 0)` na **alça interna traseira**, face frontal com umbo voltada para **`+Z`**.
   - Todos os componentes de cada item devem estar fisicamente **conectados** (zero peças flutuando ou atravessando outras de forma errada).
3. **Independência**: cada equipamento continua sendo um arquivo `.glb` independente com materiais PBR embutidos e tamanho `< 300 KB`.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `tools/blender-equipment/build_melee_defense_models.mjs`
- `tools/blender-equipment/tests/melee_defense_models.test.mjs`
- `previews/equipamentos/espada-longa.glb`
- `previews/equipamentos/espada.glb`
- `previews/equipamentos/espada-curta.glb`
- `previews/equipamentos/adaga.glb`
- `previews/equipamentos/machado.glb`
- `previews/equipamentos/martelo.glb`
- `previews/equipamentos/escudo.glb`
- `previews/equipamentos/armadura-de-couro.glb`
- `previews/equipamentos/cota-de-malha.glb`
- `previews/equipamentos/armadura-de-placas.glb`

### PROIBIDO tocar

- `previews/equipamentos/{arco-*,besta*,pergaminho*,tocha,bilis-de-dragao,flecha,virote,agua,carne-seca,macas}.glb` (Task 02)
- `apps/web/src/visual/equipment/*` (Task 03)
- `tools/blender-characters/*`, `previews/animacoes/*`, `tests/visual-equipment-qa.spec.ts`, `previews/qa-visual/*` (Task 04)
- `packages/engine/*`, `apps/server/*`

## Requisitos Detalhados

1. Inspecione cada carta oficial correspondente em `references/cards/clean/equipment/` (`great-sword`, `sword`, `short-sword`, `dagger`, `axe`, `hammer`, `shield`, `leather-armor`, `chainmail-armor`, `plate-armor`).
2. Refaça as proporções e conectividade geométrica de todos os 10 GLBs em `tools/blender-equipment/build_melee_defense_models.mjs`:
   - Reduzir grossura exagerada de lâminas, guardas, pomos, cabeças de martelo e rebites do escudo.
   - Garantir transições limpas entre empunhadura → guarda → lâmina (sem vãos nem peças flutuando).
   - No `escudo`, ajustar alça traseira na origem `(0, 0, 0)` encostada na tábua traseira, sem afastar o escudo da mão.
3. Criar `tools/blender-equipment/tests/melee_defense_models.test.mjs` validando magic header GLB 2.0, `< 300 KB`, bounds exatos dentro das faixas do Contrato Compartilhado, empunhadura cobrindo a origem `(0, 0, 0)` e ausência de sub-partes desconectadas/flutuantes.
4. Fazer commit em Conventional Commits via `@Git` na branch `feat/visual-fix-01-melee-defense-models`.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node tools/blender-equipment/build_melee_defense_models.mjs
node --test tools/blender-equipment/tests/melee_defense_models.test.mjs
npm run build -w @vigilia/web
```
