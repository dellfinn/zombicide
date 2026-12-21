# TASK 02 — Correção Visual e Geométrica: Arcos, Bestas, Pergaminhos e Itens 3D

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `previews/equipamentos/README.md` antes de começar.
- Use `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para inspecionar referências e `@desktop-commander` para build/testes.
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/visual-fix-02-ranged-magic-items-models` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere os 12 GLBs de zumbis/necromante nem faça merge automático na `main`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Inspecione as cartas oficiais em `references/cards/clean/equipment/{ranged,mixed,spells,enchantments,items}/` antes de ajustar cada modelo.

## Problemas Críticos Identificados no Print do Usuário (`besta-orc` e congêneres)

1. **`besta-orc.glb`**: os **anéis de corda dourada (`TorusGeometry`) estão flutuando no ar** fora da madeira/braços do arco; as duas lâminas frontais estão exageradas e mal encaixadas na coronha; a escala geral da besta ficou grande demais na mão do Baldric.
2. **Demais bestas e arcos**: precisam de dimensões mais compactas e coerentes com os heróis (`1.37m`–`1.92m`), cordas encostando exatamente nas pontas dos braços (zero gap!) e empunhadura real alinhada à origem `(0, 0, 0)`.
3. **Pergaminhos, Tocha e Bilis de Dragão**: proporção compacta de mão, todos os detalhes conectados ao corpo principal (selos, fitas, pingentes, corda da bilis de dragão sem flutuar).

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

1. **Unidades e escala real em metros**:
   - `arco-curto`: altura Y `0.85m–1.00m`
   - `arco-longo`: altura Y `1.18m–1.35m`
   - `besta`: comprimento Y `0.48m–0.56m`, envergadura X `0.42m–0.50m`
   - `besta-de-mao`: comprimento Y `0.30m–0.36m`, envergadura X `0.26m–0.32m`
   - `besta-de-repeticao`: comprimento Y `0.48m–0.56m`, envergadura X `0.40m–0.48m`
   - `besta-orc`: comprimento Y `0.50m–0.58m`, envergadura X `0.46m–0.54m`
   - `pergaminho`, `pergaminho-feitico`, `pergaminho-encantamento`: altura Y `0.24m–0.30m`
   - `tocha`: altura Y `0.48m–0.58m`, mantendo nós **`Cabo`** e **`Chama`** (emissive) separados
   - `bilis-de-dragao`: altura Y `0.20m–0.25m`, diâmetro `0.11m–0.14m`
   - `flecha`: comprimento Y `0.62m–0.72m`; `virote`: comprimento Y `0.30m–0.36m`
2. **Convenção obrigatória de origem e orientação**:
   - Arcos: origem `(0, 0, 0)` na empunhadura, lâminas ao longo de `±Y`, corda voltada para **`-X`** encostando exatamente nas pontas das lâminas.
   - Bestas: origem `(0, 0, 0)` na empunhadura, eixo de disparo em **`+Y`**, topo/trilho em **`+Z`**.
   - Pergaminhos, tocha e bilis: origem `(0, 0, 0)` no ponto de pegada, eixo principal em **`+Y`**.
   - Flecha e virote: origem `(0, 0, 0)` na cauda, ponta em **`+Y`**.
3. **Conectividade total**: zero anéis, cordas, fitas, selos ou lâminas flutuando desconectados da malha principal.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `tools/blender-equipment/build_ranged_magic_models.mjs`
- `tools/blender-equipment/tests/ranged_magic_models.test.mjs`
- `previews/equipamentos/arco-curto.glb`
- `previews/equipamentos/arco-longo.glb`
- `previews/equipamentos/besta.glb`
- `previews/equipamentos/besta-de-mao.glb`
- `previews/equipamentos/besta-de-repeticao.glb`
- `previews/equipamentos/besta-orc.glb`
- `previews/equipamentos/pergaminho-feitico.glb`
- `previews/equipamentos/pergaminho-encantamento.glb`
- `previews/equipamentos/pergaminho.glb`
- `previews/equipamentos/tocha.glb`
- `previews/equipamentos/bilis-de-dragao.glb`
- `previews/equipamentos/flecha.glb`
- `previews/equipamentos/virote.glb`
- `previews/equipamentos/agua.glb`
- `previews/equipamentos/carne-seca.glb`
- `previews/equipamentos/macas.glb`

### PROIBIDO tocar

- `previews/equipamentos/{espada-longa,espada,espada-curta,adaga,machado,martelo,escudo,armadura-*,cota-de-malha}.glb` (Task 01)
- `apps/web/src/visual/equipment/*` (Task 03)
- `tools/blender-characters/*`, `previews/animacoes/*`, `tests/visual-equipment-qa.spec.ts`, `previews/qa-visual/*` (Task 04)
- `packages/engine/*`, `apps/server/*`

## Requisitos Detalhados

1. Corrigir prioritariamente `besta-orc.glb`: substituir os dois `TorusGeometry` soltos por amarrações ajustadas exatamente ao raio/posição dos braços do arco (zero gap!), reduzir e integrar as duas lâminas frontais à cabeça metálica da besta e calibrar a proporção total.
2. Conferir e ajustar a posição exata das cordas de `arco-curto`, `arco-longo`, `besta`, `besta-de-mao`, `besta-de-repeticao` e `besta-orc` para tocarem exatamente as pontas das lâminas/braços.
3. Ajustar `bilis-de-dragao` (corda moldada rente à superfície do frasco de cerâmica), `pergaminho-feitico` (selo de cera/fita encostados no papel), `pergaminho-encantamento` (pingentes presos às hastes por cordões) e `tocha` (`Cabo` + `Chama`).
4. Criar `tools/blender-equipment/tests/ranged_magic_models.test.mjs` validando header GLB 2.0, `< 300 KB`, limites de bounding box do Contrato Compartilhado, nós `Cabo`/`Chama` da tocha e checagem de proximidade/conectividade das primitivas da `besta-orc` (falhando se algum anel de corda flutuar).
5. Fazer commit em Conventional Commits via `@Git` na branch `feat/visual-fix-02-ranged-magic-items-models`.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node tools/blender-equipment/build_ranged_magic_models.mjs
node --test tools/blender-equipment/tests/ranged_magic_models.test.mjs
npm run build -w @vigilia/web
```
