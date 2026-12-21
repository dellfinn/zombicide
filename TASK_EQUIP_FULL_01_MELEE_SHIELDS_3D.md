# TASK 01 — Modelagem 3D Independente: Armas Corpo a Corpo, Escudo e Armaduras (Black Plague)

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `previews/equipamentos/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais (e `@desktop-commander` / `@codebase-memory-mcp` conforme necessário).
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/equip-full-01-melee-shields-3d` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; respeite estritamente o escopo de arquivos desta frente.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Antes de modelar cada item, inspecione a arte oficial correspondente em `references/cards/clean/equipment/`.
- Ao concluir, valide com `node --test` e `npm run build -w @vigilia/web`, e faça commit em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (Shared Contract — Idêntico nas 5 Frentes)

### 1. Independência Total dos Equipamentos 3D

- **Todo equipamento é um arquivo `.glb` independente** em `previews/equipamentos/<id>.glb`, com textura PBR embutida e dimensões em metros.
- Nenhum equipamento pode ser fundido à geometria dos personagens.
- **Convenção de origem e orientação (obrigatória para encaixe em `RightHand` / `LeftHand`)**:
  - Armas corpo a corpo (`espada-longa`, `espada`, `espada-curta`, `adaga`, `machado`, `martelo`): origem `(0, 0, 0)` no centro da empunhadura, lâmina/cabeça apontando em `+Y`, gume frontal em `+Z`.
  - Escudo (`escudo`): origem `(0, 0, 0)` na alça interna traseira, face frontal voltada para `+Z`.
  - Armaduras (`armadura-de-couro`, `cota-de-malha`, `armadura-de-placas`): origem centrada no torso para exibição em ficha/inventário 3D.

### 2. Novos IDs de Equipamentos Reservados

- `espada-longa` (`previews/equipamentos/espada-longa.glb`) — **dono: Task 01**
- `pergaminho-feitico` (`previews/equipamentos/pergaminho-feitico.glb`) — **dono: Task 02**
- `pergaminho-encantamento` (`previews/equipamentos/pergaminho-encantamento.glb`) — **dono: Task 02**

### 3. Mapeamento de Posturas / Animações por Armamento

- `unarmed`, `sword_1h` (`espada`, `espada-curta`, `adaga`, `machado`), `heavy_2h` (`martelo`, `machado-duplo`, `espada-longa`), `sword_shield` (`escudo` + 1M), `bow` (`arco-curto`, `arco-longo`), `crossbow` (`besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`), `magic` (`pergaminho-feitico`, `pergaminho-encantamento`, `pergaminho`, `grimorio`, `grimorio-azul`, `tocha`, `bilis-de-dragao`).

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `tools/blender-equipment/build_melee_and_defense.py`
- `tools/blender-equipment/tests/melee_defense_glb.test.mjs`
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
- `previews/animacoes/*`, `apps/web/src/visual/animations/*` (Task 03)
- `apps/web/src/visual/assets/*`, `apps/web/src/visual/equipment/*`, `packages/engine/*` (Task 04)
- `apps/web/src/visual/studio/*`, `apps/web/src/visual/survivors/*` (Task 05)

## Requisitos Detalhados

1. Inspecione todas as artes de referência em `references/cards/clean/equipment/`:
   - `melee/great-sword.webp` → **`espada-longa.glb`**: espada longa de duas mãos (~1.25m), lâmina reta longa de aço com canal central, guarda metálica suavemente curvada, punho longo enrolado em couro escuro e pomo arredondado de bronze.
   - `melee/sword.webp` → **`espada.glb`**: espada medieval de 1 mão (~0.92m), guarda reta retorcida, punho em couro escuro e pomo facetado de aço.
   - `melee/short-sword.webp` → **`espada-curta.glb`**: lâmina mais curta (~0.68m), guarda compacta, punho vermelho com tiras cruzadas claras e pomo circular.
   - `melee/dagger.webp` → **`adaga.glb`**: adaga (~0.40m), lâmina larga afiada com sulco central, guarda metálica pontiaguda e punho de couro vermelho com anel central de aço.
   - `melee/axe.webp` → **`machado.glb`**: machado de batalha de lâmina única curva (~0.82m), cabo de madeira longo levemente curvado, reforço metálico lateral com rebites.
   - `melee/hammer.webp` → **`martelo.glb`**: martelo de guerra (~0.75m), cabeça retangular maciça de ferro cinza desgastado, cabo de madeira com empunhadura enrolada em tecido bege claro.
   - `shields/shield.webp` → **`escudo.glb`**: escudo redondo (~0.62m de diâmetro) de tábuas verticais de madeira marrom, aro externo de aço rebitado e umbo central metálico com rebites.
   - `armor/leather-armor.webp`, `armor/chainmail-armor.webp`, `armor/plate-armor.webp` → modelagem limpa com materiais PBR fiéis às cartas (incluindo ombreiras ornamentadas e segmentos articulados na Armadura de Placas).
2. Crie `tools/blender-equipment/build_melee_and_defense.py` reproduzível via Blender CLI (`blender --background --python ...`) gerando os 10 GLBs otimizados (baixo poly adequado para web, < 300 KB por peça, texturas PBR embutidas).
3. Crie `tools/blender-equipment/tests/melee_defense_glb.test.mjs` validando:
   - Todos os 10 arquivos `.glb` existem, possuem header mágico `glTF` válido e tamanho > 10 KB.
   - Bounding boxes em metros dentro das faixas esperadas e origem coerente com a empunhadura.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test tools/blender-equipment/tests/melee_defense_glb.test.mjs
npm run build -w @vigilia/web
```
