# TASK 01 — Pipeline Modular de Modelos Limpos e Animações Individuais dos Heróis

## Contexto e Regras Obrigatórias
- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais.
- Crie e trabalhe em um **git worktree dedicado** com branch própria: `feat/modular-anim-01-hero-assets` (nunca dê `git checkout` simultaneamente na árvore principal).
- **Preserve alterações locais não relacionadas**, especialmente os **12 GLBs de animação dos zumbis/necromante** (`aberracao.glb`, `abominacao.glb`, `balofo-monge.glb`, `balofo.glb`, `corredor-esguio.glb`, `corredor.glb`, `lerda-touca.glb`, `lerda-vestido.glb`, `lerdo-guarda.glb`, `lerdo-tunica.glb`, `lerdo.glb`, `necromante.glb`), que já foram validados e devem permanecer intactos.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, faça commits pequenos em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Problema a Resolver
As animações anteriores dos 6 heróis (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`) ficaram estranhas porque:
1. Os GLBs dos heróis (`previews/herois/*.glb`) ainda continham nós de apresentação/armas embutidos (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Martelo`), acoplando visualmente corpo e arma.
2. Cada personagem pode equipar **qualquer equipamento** no jogo (arco, espada, escudo, adaga, martelo, besta, magia), mas as animações antigas assumiam uma única postura fixa por herói.

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

### 1. Posturas de Equipamento (`EquipmentStance`)
```ts
export type EquipmentStance =
  | 'unarmed'       // Sem arma equipada
  | 'sword_1h'      // espada, espada-curta, adaga, machado (1 mão)
  | 'heavy_2h'      // martelo, machado-duplo (arma pesada)
  | 'sword_shield'  // qualquer arma 1M + escudo, ou apenas escudo na mão esquerda
  | 'bow'           // arco-curto, arco-longo (arco na LeftHand, saque na RightHand)
  | 'crossbow'      // besta, besta-de-mao, besta-de-repeticao, besta-orc
  | 'magic'         // grimorio, grimorio-azul, pergaminho, tocha, bilis-de-dragao ou conjuração
```

### 2. Convenção de Nomes de Clipes nos GLBs dos Heróis (`previews/animacoes/{hero}.glb`)
- **Clipes base obrigatórios** (fallback universal / retrocompatibilidade):
  - `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`
- **Clipes modulares por postura** (padrão `<base>_<stance>`, sempre em minúsculas):
  - Idle por postura: `repouso_unarmed`, `repouso_sword_1h`, `repouso_heavy_2h`, `repouso_sword_shield`, `repouso_bow`, `repouso_crossbow`, `repouso_magic`
  - Ataque por postura: `atacar_unarmed`, `atacar_sword_1h`, `atacar_heavy_2h`, `atacar_sword_shield`, `atacar_bow`, `atacar_crossbow`, `atacar_magic`
  - Opcionais de locomoção: `andar_<stance>`, `correr_<stance>` (se ausentes, o `CharacterAnimationController` faz fallback para `andar` / `correr`).

### 3. Sockets Canônicos do Esqueleto (21 ossos)
- Ossos de acoplamento obrigatórios em todos os 6 heróis: `RightHand`, `LeftHand`, `Spine`, `Chest`, `Hips`, `Head`.
- **Regra de pulso limpo**: durante o retargeting/geração de animações dos heróis, `RightHand` e `LeftHand` devem preservar orientação consistente e sem torção anômala para que qualquer equipamento acoplado pelos offsets do Agente 3 aponte corretamente.
- **Regra de corpo sem armas**: nenhum `previews/herois/{hero}.glb` pode conter malhas ou nós fixos de armas incorporadas ao corpo (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Martelo`).

### 4. Exportações de Referência entre Agentes
- Agente 2 (`apps/web/src/visual/animations`): exporta `EquipmentStance`, `resolveEquipmentStance(equippedItemIds)`, `resolveClipNameForStance(state, stance, hasClip)` e `CharacterAnimationController.setStance(stance)`.
- Agente 3 (`apps/web/src/visual/equipment`): exporta `resolveEquipmentAttachment(characterId, equipmentId, slotIndex?, stance?)` e `attachEquipmentLoadout(...)`.
- Agente 4 (`apps/web/src/visual/survivors` e `studio`): consome os contratos acima em `GltfSurvivorModel.tsx`, `StudioViewport3D.tsx` e `DebugStudio.tsx`.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar
- `previews/herois/ann.glb`
- `previews/herois/baldric.glb`
- `previews/herois/clovis.glb`
- `previews/herois/nelly.glb`
- `previews/herois/samson.glb`
- `previews/herois/silas.glb`
- `previews/animacoes/ann.glb`
- `previews/animacoes/baldric.glb`
- `previews/animacoes/clovis.glb`
- `previews/animacoes/nelly.glb`
- `previews/animacoes/samson.glb`
- `previews/animacoes/silas.glb`
- `tools/blender-characters/strip_hero_weapons.mjs` (novo)
- `tools/blender-characters/build_hero_modular_animations.mjs` (novo)
- `tools/blender-characters/retarget_mixamo.mjs` (atualizar para separar claramente zumbis vs heróis ou delegar heróis ao script modular)
- `tools/blender-characters/tests/hero_modular_assets.test.mjs` (novo)

### PROIBIDO tocar
- Qualquer GLB de zumbi ou necromante em `previews/animacoes/` (`lerdo*`, `corredor*`, `balofo*`, `abominacao`, `aberracao`, `necromante`).
- `previews/equipamentos/*`
- `apps/web/src/visual/animations/*` (Agente 2)
- `apps/web/src/visual/equipment/*` (Agente 3)
- `apps/web/src/visual/survivors/*` e `apps/web/src/visual/studio/*` (Agente 4)
- `packages/engine/*`, `apps/server/*`, `package.json`.

## Requisitos Detalhados
1. **Desacoplar totalmente armas da malha dos 6 heróis (`strip_hero_weapons.mjs`)**:
   - Inspecionar a hierarquia real de nós e malhas dos 6 arquivos em `previews/herois/*.glb` (e verificar `references/characters/` se existir).
   - Remover definitivamente da cena/hierarquia os nós de armas fixas (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Martelo`) preservando intactos a malha corporal, roupas, capa, materiais, skinning e os 21 ossos do esqueleto.
   - Salvar backup antes da limpeza em `tools/mixamo-inbox/_backup_herois_raw/` (não commitar pasta temporária se estiver no `.gitignore`, ou manter apenas os GLBs limpos em `previews/herois/`).
2. **Construir pipeline individual de animações modulares por herói (`build_hero_modular_animations.mjs`)**:
   - Utilizar os rigs limpos de cada um dos 6 heróis (`ann` 1.76m, `baldric` 1.82m, `clovis` 1.88m, `nelly` 1.75m, `samson` 1.37m anão compacto, `silas` 1.92m elfo alto) levando em conta proporções individuais (altura de `Hips`, envergadura de ombros, braços, distância segura da cabeça/ombros para evitar clipping especialmente no `samson`).
   - Gerar em cada `previews/animacoes/{hero}.glb` todos os clipes base (`repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`) **E** todos os clipes de postura (`repouso_<stance>` e `atacar_<stance>` para as 7 posturas do Contrato Compartilhado).
   - Usar fontes reais disponíveis em `tools/mixamo-inbox/` (Mixamo + KayKit `Knight.glb` CC0) combinadas com calibração por esqueleto e travamento de pulso (`RightHand`, `LeftHand`) sem torção.
   - Garantir que:
     - Em `repouso_bow` / `atacar_bow`: `LeftHand` fica à frente sustentando o arco na vertical e `RightHand` em posição de saque/corda.
     - Em `repouso_sword_1h` / `atacar_sword_1h`: guarda limpa de espadachim com `RightHand` à frente sem atravessar o torso.
     - Em `repouso_heavy_2h` / `atacar_heavy_2h`: postura firme de arma pesada sem clipping com ombro ou cabeça (atenção especial ao `samson`).
     - Em `repouso_sword_shield` / `atacar_sword_shield`: `LeftHand` elevada/projetada em defesa de escudo e `RightHand` pronta para golpe.
     - Em `repouso_crossbow` / `atacar_crossbow`: `RightHand` apontando frontalmente estável.
     - Em `repouso_magic` / `atacar_magic`: gestos arcanos distintos de ataque físico.
     - Em `repouso_unarmed` / `atacar_unarmed`: postura neutra sem arma e golpe desarmado.
3. **Testes de regressão (`tools/blender-characters/tests/hero_modular_assets.test.mjs`)**:
   - Validar os 6 `previews/herois/*.glb`: 0 nós de armas embutidas (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Martelo`), todos os 6 ossos de socket presentes.
   - Validar os 6 `previews/animacoes/*.glb`: 0 `NaN`, todos os clipes base + todos os 14 clipes `<repouso|atacar>_<stance>` presentes, durações > 0, e verificação geométrica de que `RightHand`/`LeftHand` não colidem com `Head` em nenhuma postura `repouso_*`.

## Verificação Obrigatória
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node tools/blender-characters/strip_hero_weapons.mjs
node tools/blender-characters/build_hero_modular_animations.mjs
node --test tools/blender-characters/tests/hero_modular_assets.test.mjs
npm run build -w @vigilia/web
```
