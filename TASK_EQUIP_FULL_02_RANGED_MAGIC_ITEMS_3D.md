# TASK 02 — Modelagem 3D Independente: Arcos, Bestas, Feitiços/Pergaminhos e Itens (Black Plague)

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `previews/equipamentos/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais (e `@desktop-commander` / `@codebase-memory-mcp` conforme necessário).
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/equip-full-02-ranged-magic-items-3d` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; respeite estritamente o escopo de arquivos desta frente.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Antes de modelar cada item, inspecione a arte oficial correspondente em `references/cards/clean/equipment/`.
- Ao concluir, valide com `node --test` e `npm run build -w @vigilia/web`, e faça commit em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (Shared Contract — Idêntico nas 5 Frentes)

### 1. Independência Total dos Equipamentos 3D

- **Todo equipamento é um arquivo `.glb` independente** em `previews/equipamentos/<id>.glb`, com textura PBR embutida e dimensões em metros.
- Nenhum equipamento pode ser fundido à geometria dos personagens.
- **Convenção de origem e orientação (obrigatória para encaixe em `RightHand` / `LeftHand`)**:
  - Arcos (`arco-curto`, `arco-longo`): origem `(0, 0, 0)` na empunhadura, lâminas ao longo de `±Y`, corda voltada para `-X`.
  - Bestas (`besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`): origem `(0, 0, 0)` na empunhadura traseira, eixo de disparo em `+Y`.
  - Pergaminhos, Tocha e Bile de Dragão (`pergaminho-feitico`, `pergaminho-encantamento`, `pergaminho`, `tocha`, `bilis-de-dragao`): origem `(0, 0, 0)` no ponto de pegada, eixo principal em `+Y`.
  - Munições (`flecha`, `virote`): origem na cauda, ponta em `+Y`.

### 2. Novos IDs de Equipamentos Reservados

- `espada-longa` (`previews/equipamentos/espada-longa.glb`) — **dono: Task 01**
- `pergaminho-feitico` (`previews/equipamentos/pergaminho-feitico.glb`) — **dono: Task 02**
- `pergaminho-encantamento` (`previews/equipamentos/pergaminho-encantamento.glb`) — **dono: Task 02**

### 3. Mapeamento de Posturas / Animações por Armamento

- `unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `tools/blender-equipment/build_ranged_magic_items.py`
- `tools/blender-equipment/tests/ranged_magic_items_glb.test.mjs`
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
- `previews/animacoes/*`, `apps/web/src/visual/animations/*` (Task 03)
- `apps/web/src/visual/assets/*`, `apps/web/src/visual/equipment/*`, `packages/engine/*` (Task 04)
- `apps/web/src/visual/studio/*`, `apps/web/src/visual/survivors/*` (Task 05)

## Requisitos Detalhados

1. Inspecione todas as artes oficiais em `references/cards/clean/equipment/` e modele fielmente:
   - `ranged/short-bow.webp` → **`arco-curto.glb`**: arco recurvo compacto (~1.0m) com empunhadura de couro costurado e amarrações claras nas pontas.
   - `ranged/longbow.webp` → **`arco-longo.glb`**: arco longo tradicional (~1.45m) de madeira curvada, empunhadura de couro costurado e pontas reforçadas.
   - `ranged/crossbow.webp` → **`besta.glb`**: coronha de madeira marrom, arco metálico frontal, estribo de aço na frente e virote encaixado.
   - `ranged/hand-crossbow.webp` → **`besta-de-mao.glb`**: besta compacta de uma mão com **dois virotes paralelos** e gatilho inferior metálico (fiel à carta!).
   - `ranged/repeating-crossbow.webp` → **`besta-de-repeticao.glb`**: corpo de madeira escura com **carregador superior inclinado** e **alavanca metálica de engatilhamento** (fiel à carta!).
   - `mixed/orcish-crossbow.webp` → **`besta-orc.glb`**: corpo reforçado com chapas de aço rebitadas, cordas grossas amarradas nos braços e **duas lâminas frontais de combate corpo a corpo** (fiel à carta!).
   - `spells/fireball.webp`, `death-strike.webp`, `inferno.webp`, `lightning-bolt.webp`, `mana-blast.webp` → **`pergaminho-feitico.glb`**: pergaminho envelhecido desenrolado com runas vermelhas, **selo de cera vermelha com caveira** e fita desgastada (opcionalmente acompanhado do estojo cilíndrico metálico ornamentado).
   - `enchantments/healing.webp`, `invisibility.webp`, `repulse.webp`, `speed.webp` → **`pergaminho-encantamento.glb`** (e atualizar `pergaminho.glb` mantendo compatibilidade): pergaminho desenrolado em hastes com ponteiras metálicas e **cordões com pingentes roxos**.
   - `items/torch.webp` → **`tocha.glb`**: cabo de madeira escura com nó `Cabo` e topo envolto em pano/chama separada em emissive.
   - `items/dragon-bile.webp` → **`bilis-de-dragao.glb`**: **frasco bulboso canelado de cerâmica bege/cinza envolto em corda de cânhamo e gargalo vedado com pano** (substituindo o frasco verde genérico com caveira).
   - `items/plenty-of-arrows.webp`, `plenty-of-bolts.webp`, `water.webp`, `salted-meat.webp`, `apples.webp` → atualizar `flecha.glb`, `virote.glb`, `agua.glb`, `carne-seca.glb` e `macas.glb`.
2. Crie `tools/blender-equipment/build_ranged_magic_items.py` reproduzível via Blender CLI gerando os 16 GLBs otimizados (< 300 KB por peça).
3. Crie `tools/blender-equipment/tests/ranged_magic_items_glb.test.mjs` validando header mágico `glTF`, tamanho e bounds dos 16 arquivos.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test tools/blender-equipment/tests/ranged_magic_items_glb.test.mjs
npm run build -w @vigilia/web
```
