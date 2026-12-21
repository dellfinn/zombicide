# TASK 04 — Correção de Poses/Animações dos 6 Heróis e Auditoria Visual Multi-Frame via Playwright

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Use `@Git` para todas as operações Git locais, `@desktop-commander` para shell/arquivos e `@Playwright` (em **aba própria via `browser_tabs`**, Chrome headless porta `9222`) para validação visual em `http://localhost:5173/?studio=1`.
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/visual-fix-04-hero-anims-and-visual-qa` (nunca dê `git checkout` simultaneamente na árvore principal).
- **PRESERVE INTACTOS** todos os 12 GLBs de zumbis e necromante em `previews/animacoes/`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.

## Problema Identificado na Auditoria Visual

No print do usuário (`Baldric` com `besta-orc` no clipe `repouso`), a pose dos braços/mãos está aberta em gesto genérico de conjuração, sem segurar/sustentar o equipamento de forma natural. É necessário revisar **todos os 6 heróis × 7 posturas** (`unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`) nos clipes `repouso_*`, `andar`, `correr` e `atacar_*`, e validar visualmente com frames capturados antes e depois.

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

1. **Clipes obrigatórios em `previews/animacoes/{hero}.glb`** (25 clipes por herói):
   - 11 base: `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`
   - 14 modulares: `repouso_<stance>` e `atacar_<stance>` para `unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`.
2. **Regras anatômicas e de postura**:
   - `repouso_crossbow` / `atacar_crossbow`: `RightHand` posicionada à frente na altura do peito/ombro segurando a coronha, `LeftHand` próxima ao apoio dianteiro — **nunca** com braços abertos em gesto de magia!
   - `repouso_bow` / `atacar_bow`: `LeftHand` estendida à frente segurando o arco na vertical, `RightHand` na linha de saque/corda.
   - `repouso_sword_1h` / `atacar_sword_1h`: guarda firme de espada com `RightHand` à frente sem atravessar o torso.
   - `repouso_heavy_2h` / `atacar_heavy_2h`: postura firme de duas mãos sem colisão com cabeça/ombros (atenção especial ao `samson` `1.37m`).
   - `repouso_sword_shield` / `atacar_sword_shield`: `LeftHand` elevada protegendo a frente do tronco e `RightHand` em guarda de golpe.
   - `repouso_magic` / `atacar_magic`: gestos arcanos distintos do combate físico.
   - `repouso_unarmed` / `atacar_unarmed`: postura neutra sem arma e golpe desarmado.
   - Em **todas** as posturas: pulsos (`RightHand`, `LeftHand`) limpos sem torção anômala.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `tools/blender-characters/build_hero_modular_animations.mjs`
- `tools/blender-characters/tests/hero_modular_assets.test.mjs`
- `previews/animacoes/ann.glb`
- `previews/animacoes/baldric.glb`
- `previews/animacoes/clovis.glb`
- `previews/animacoes/nelly.glb`
- `previews/animacoes/samson.glb`
- `previews/animacoes/silas.glb`
- `tests/visual-equipment-qa.spec.ts`
- `previews/qa-visual/*` (screenshots antes/depois para auditoria)

### PROIBIDO tocar

- Qualquer GLB de zumbi/necromante em `previews/animacoes/`
- `previews/equipamentos/*`, `tools/blender-equipment/*` (Tasks 01 e 02)
- `apps/web/src/visual/equipment/*` (Task 03)
- `packages/engine/*`, `apps/server/*`

## Requisitos Detalhados

1. **Fase 1 — Captura Baseline (ANTES)**: com `npm run dev` ativo em `http://localhost:5173`, usar `@Playwright` em aba própria (`browser_tabs`) para capturar screenshots em `previews/qa-visual/before/` de pelo menos:
   - `baldric` com `besta-orc` (`repouso`, `atacar`)
   - `clovis` com `espada-longa` (`repouso`, `atacar`)
   - `ann` com `espada` + `escudo` (`repouso`, `atacar`)
   - `silas` com `arco-longo` (`repouso`, `atacar`)
   - `samson` com `martelo` (`repouso`, `atacar`)
   - `nelly` com `adaga` (`repouso`, `atacar`)
2. **Fase 2 — Ajuste das Animações Modulares**: refinar `STANCE_OFFSETS` e `HERO_PROFILES` em `tools/blender-characters/build_hero_modular_animations.mjs` garantindo que `RightHand`/`LeftHand`, tronco e braços correspondam fielmente a cada postura sem colisão com cabeça/ombros (especialmente `samson` `1.37m` e `baldric` com `crossbow`/`bow`).
3. **Fase 3 — Captura Pós-Correção (DEPOIS) + Testes**:
   - Capturar os mesmos ângulos/frames em `previews/qa-visual/after/` via `@Playwright` e inspecionar visualmente comparando antes vs. depois.
   - Atualizar `tools/blender-characters/tests/hero_modular_assets.test.mjs` incluindo validação geométrica das posições relativas das mãos em `repouso_bow`, `repouso_crossbow` e `repouso_sword_shield`.
4. Fazer commit em Conventional Commits via `@Git` na branch `feat/visual-fix-04-hero-anims-and-visual-qa`.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node tools/blender-characters/build_hero_modular_animations.mjs
node --test tools/blender-characters/tests/hero_modular_assets.test.mjs
npm run build -w @vigilia/web
```
