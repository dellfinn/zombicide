# TASK 03 — Animações Dedicadas por Armamento para Todos os 6 Heróis

## Contexto e Regras Obrigatórias
- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/animations/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais (e `@desktop-commander` / `@codebase-memory-mcp` conforme necessário).
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/equip-full-03-weapon-animations` (nunca dê `git checkout` simultaneamente na árvore principal).
- **PROIBIDO tocar nos 12 GLBs de zumbis e necromante** em `previews/animacoes/`. Altere somente os 6 GLBs de animação dos heróis (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`).
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, valide com `node --test` e `npm run build -w @vigilia/web`, e faça commit em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (Shared Contract — Idêntico nas 5 Frentes)

### 1. Posturas / Perfis de Animação por Armamento
Manter 100% compatível `EquipmentStance`:
```ts
export type EquipmentStance =
  | 'unarmed'       // Sem arma equipada
  | 'sword_1h'      // espada, espada-curta, adaga, machado (1 mão)
  | 'heavy_2h'      // martelo, machado-duplo, espada-longa (arma pesada / 2 mãos)
  | 'sword_shield'  // qualquer arma 1M + escudo, ou apenas escudo na mão esquerda
  | 'bow'           // arco-curto, arco-longo (arco na LeftHand, saque na RightHand)
  | 'crossbow'      // besta, besta-de-mao, besta-de-repeticao, besta-orc
  | 'magic'         // pergaminho-feitico, pergaminho-encantamento, pergaminho, grimorio, grimorio-azul, tocha, bilis-de-dragao
```
E exportar `resolveWeaponClipName(state, equippedItemIds, availableClipNames)` que resolve primeiro clipes específicos de sub-armamento quando disponíveis (ex.: `atacar_dual_dagger`, `atacar_great_sword`, `atacar_hand_crossbow`, `atacar_axe`, `atacar_hammer`, `atacar_torch`, `magia_scroll`) antes de cair para `<baseClip>_<stance>` e `<baseClip>`, preservando 100% de fallback para zumbis e GLBs legados.

### 2. Novos IDs de Equipamentos Reconhecidos em `stanceResolver.ts`
- `espada-longa` → `heavy_2h`
- `pergaminho-feitico` → `magic`
- `pergaminho-encantamento` → `magic`

## Ownership Exclusivo de Arquivos

### Permitido criar / editar
- `tools/blender-characters/build_hero_modular_animations.mjs`
- `previews/animacoes/ann.glb`
- `previews/animacoes/baldric.glb`
- `previews/animacoes/clovis.glb`
- `previews/animacoes/nelly.glb`
- `previews/animacoes/samson.glb`
- `previews/animacoes/silas.glb`
- `apps/web/src/visual/animations/types.ts`
- `apps/web/src/visual/animations/stanceResolver.ts`
- `apps/web/src/visual/animations/AnimationController.ts`
- `apps/web/src/visual/animations/index.ts`
- `apps/web/src/visual/animations/README.md`
- `apps/web/src/visual/animations/tests/stanceResolver.test.ts`

### PROIBIDO tocar
- `previews/equipamentos/*` (Tasks 01 e 02)
- `previews/animacoes/{aberracao,abominacao,balofo*,corredor*,lerd*,necromante}.glb`
- `apps/web/src/visual/assets/*`, `apps/web/src/visual/equipment/*`, `packages/engine/*` (Task 04)
- `apps/web/src/visual/studio/*`, `apps/web/src/visual/survivors/*` (Task 05)

## Requisitos Detalhados
1. Evoluir `tools/blender-characters/build_hero_modular_animations.mjs` para gerar nos 6 GLBs de heróis clipes distintos e legíveis para cada armamento/postura:
   - Clipes base preservados: `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`.
   - Clipes por postura (`repouso_<stance>`, `andar_<stance>`, `correr_<stance>`, `atacar_<stance>` para todas as 7 posturas).
   - Clipes de ataque/uso diferenciados por armamento:
     - `atacar_dagger` / `atacar_dual_dagger` (estocadas rápidas alternadas)
     - `atacar_great_sword` (arco amplo com duas mãos)
     - `atacar_axe` (golpe descendente com peso no ombro)
     - `atacar_hammer` (impacto vertical pesado de esmagamento)
     - `atacar_bow` (braço esquerdo estendido segurando arco + mão direita puxando corda e soltando)
     - `atacar_crossbow` e `atacar_hand_crossbow` (mira estável + recuo curto)
     - `magia_magic` (mão esquerda ergue pergaminho, mão direita conjura projeção arcana)
     - `atacar_torch` (arremesso/iluminação com tocha ou bile de dragão)
2. Atualizar `stanceResolver.ts` e `AnimationController.ts` para reconhecer `espada-longa`, `pergaminho-feitico` e `pergaminho-encantamento`, e priorizar o clipe específico do armamento ativo antes do clipe da postura.
3. Adicionar testes de regressão em `apps/web/src/visual/animations/tests/stanceResolver.test.ts` cobrindo todas as 32 cartas/IDs de equipamento e verificando que os 6 GLBs de animação dos heróis contêm os clipes esperados.

## Verificação Obrigatória
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/animations/tests/stanceResolver.test.ts
npm run build -w @vigilia/web
```
