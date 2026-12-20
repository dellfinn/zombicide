# TASK 02 — Controlador de Animação Orientado a Postura (`EquipmentStance`)

## Contexto e Regras Obrigatórias
- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/animations/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais.
- Crie e trabalhe em um **git worktree dedicado** com branch própria: `feat/modular-anim-02-stance-controller` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere `packages/engine/`, `apps/server/`, `previews/` ou outros módulos de `apps/web/src/visual/`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, faça commits pequenos em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Problema a Resolver
Hoje `CharacterAnimationController` mapeia cada `VisualAnimationState` para um único clipe fixo (`IDLE -> repouso`, `ATTACKING -> atacar`), sem considerar qual equipamento o personagem está empunhando. Como qualquer sobrevivente pode trocar livremente entre arco, espada, escudo, martelo, adaga, besta e magia, o controlador precisa resolver animações dinamicamente pela postura (`EquipmentStance`) com transição suave e fallback seguro para personagens que não possuem clipes de postura (como os 12 zumbis e o necromante).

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
- **Clipes base obrigatórios**: `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`
- **Clipes modulares por postura**: `<base>_<stance>` (ex.: `repouso_bow`, `atacar_bow`, `repouso_sword_1h`, `atacar_sword_1h`, `repouso_sword_shield`, `atacar_sword_shield`, `repouso_heavy_2h`, `atacar_heavy_2h`, `repouso_crossbow`, `atacar_crossbow`, `repouso_magic`, `atacar_magic`, `repouso_unarmed`, `atacar_unarmed`; opcionais `andar_<stance>`, `correr_<stance>`).
- **Ordem de resolução para um `(state, stance)`**:
  1. `<baseClip>_<stance>` (ex.: `repouso_bow`) se existir no GLB.
  2. Para `sword_shield`, se `<baseClip>_sword_shield` não existir, tentar `<baseClip>_sword_1h` antes do fallback base.
  3. `<baseClip>` (ex.: `repouso`) — garante 100% de compatibilidade com os 12 zumbis e GLBs antigos.
  4. Fallbacks existentes (`RUNNING -> andar`, `CASTING/OPENING -> atacar`, depois `repouso`, depois primeiro clipe disponível).

### 3. API Pública Exportada por `apps/web/src/visual/animations/index.ts`
```ts
export type {
  EquipmentStance,
  VisualAnimationState,
  CharacterClipName,
  ObjectClipName,
  PlayAnimationOptions,
} from './types.ts'

export {
  EQUIPMENT_STANCES,
  resolveEquipmentStance,
  resolveClipNameForStance,
} from './stanceResolver.ts'
```
- `resolveEquipmentStance(equippedItemIds?: readonly string[] | null): EquipmentStance`
  - Função pura (sem Three.js, sem DOM), determinística e case-insensitive.
  - Regras de precedência:
    - Lista vazia ou apenas itens não-mão (armaduras, comida, flecha/virote): `'unarmed'`
    - Contém `arco-curto` ou `arco-longo`: `'bow'`
    - Contém `besta`, `besta-de-mao`, `besta-de-repeticao` ou `besta-orc`: `'crossbow'`
    - Contém `escudo` (sozinho ou combinado com arma 1M): `'sword_shield'`
    - Contém `martelo` ou `machado-duplo`: `'heavy_2h'`
    - Contém `espada`, `espada-curta`, `adaga` ou `machado`: `'sword_1h'`
    - Contém `grimorio`, `grimorio-azul`, `pergaminho`, `tocha` ou `bilis-de-dragao`: `'magic'`
    - Qualquer ID desconhecido: `'unarmed'`
- `CharacterAnimationController`:
  - `options.initialStance?: EquipmentStance` (default `'unarmed'`).
  - `getStance(): EquipmentStance`
  - `setStance(stance: EquipmentStance, options?: { readonly fadeInSec?: number }): boolean`
    - Se a postura mudar e o estado atual for `IDLE`, `WALKING` ou `RUNNING` (e não for `DYING`/`DEAD`), faz cross-fade suave para o novo clipe resolvido (retornando `true` se trocou de clipe).
    - Se o estado atual for uma ação pontual (`ATTACKING`, `TAKING_DAMAGE`, `OPENING`, `CASTING`), atualiza `currentStance` imediatamente para que o retorno automático a `IDLE` já use a nova postura.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar
- `apps/web/src/visual/animations/types.ts`
- `apps/web/src/visual/animations/stanceResolver.ts` (novo)
- `apps/web/src/visual/animations/AnimationController.ts`
- `apps/web/src/visual/animations/index.ts`
- `apps/web/src/visual/animations/README.md`
- `apps/web/src/visual/animations/tests/animations.test.ts`
- `apps/web/src/visual/animations/tests/stanceResolver.test.ts` (novo)

### PROIBIDO tocar
- `apps/web/src/visual/equipment/*` (Agente 3)
- `apps/web/src/visual/survivors/*` e `apps/web/src/visual/studio/*` (Agente 4)
- `apps/web/src/visual/enemies/*`
- `previews/*`, `tools/*`, `packages/engine/*`, `apps/server/*`.

## Requisitos Detalhados
1. Em `types.ts`: adicionar `EquipmentStance` e `LOOPING_CLIP_PREFIXES` (garantindo que qualquer clipe `repouso_*`, `andar_*`, `correr_*` rode em loop contínuo, não apenas o nome exato `'repouso'`).
2. Em `stanceResolver.ts`: implementar `EQUIPMENT_STANCES`, `resolveEquipmentStance` e `resolveClipNameForStance` como funções puras e totalmente tipadas.
3. Em `AnimationController.ts`:
   - Integrar `currentStance` em `resolveClipForState`.
   - Garantir que `LOOPING_CLIP_NAMES` / checagem de loop reconheça `repouso_*`, `andar_*`, `correr_*`.
   - Implementar `getStance()` e `setStance(stance, options)`.
   - Garantir retrocompatibilidade total: todos os testes existentes de `animations.test.ts` devem continuar passando sem quebra (inclusive para zumbis sem clipes de postura).
4. Atualizar `apps/web/src/visual/animations/README.md` documentando o novo contrato de posturas (`EquipmentStance`), convenção `<clip>_<stance>` e regra de fallback.
5. Escrever testes de regressão completos cobrindo:
   - Mapeamento de todos os 28 `EquipmentAssetId` em `resolveEquipmentStance` + combinações de 2 mãos (`['espada', 'escudo'] -> 'sword_shield'`, `['adaga', 'adaga'] -> 'sword_1h'`, `['arco-curto', 'flecha'] -> 'bow'`, `['armadura-de-placas'] -> 'unarmed'`).
   - Resolução de clipes com e sem sufixo `_<stance>`, fallback `sword_shield -> sword_1h -> base`, loop automático em `repouso_bow` / `andar_bow`, cross-fade ao chamar `setStance('bow')` durante `IDLE`, e preservação de `DYING`/`DEAD` ao chamar `setStance`.

## Verificação Obrigatória
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/animations/tests/*.test.ts
npm run build -w @vigilia/web
```
