# Módulo `visual/animations/`

Controlador de animações esqueléticas (`CharacterAnimationController`) baseado em `THREE.AnimationMixer` para os 20 arquivos GLB em `previews/animacoes/`, com resolução orientada a armamento e postura (`EquipmentStance`) para os 6 heróis e fallback seguro para os 12 GLBs de zumbis/necromante.

## Estados visuais

`IDLE` (`repouso`), `WALKING` (`andar`), `RUNNING` (`correr`), `ATTACKING` (`atacar`), `TAKING_DAMAGE` (`dano`), `DYING` (`morrer`), `DEAD` (`morrer` travado no último quadro), `OPENING` (`abrir`), `CASTING` (`magia`).

## Posturas de equipamento (`EquipmentStance`)

`unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`.

A função pura `resolveEquipmentStance(equippedItemIds?)` determina a postura de forma determinística e case-insensitive seguindo esta precedência:

1. Lista vazia ou apenas itens não-mão (armaduras, comida, flecha/virote): `'unarmed'`
2. `arco-curto`, `arco-longo` (e aliases do motor `short_bow`, `longbow`): `'bow'`
3. `besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc` (e aliases do motor): `'crossbow'`
4. `escudo` (sozinho ou combinado com arma 1M): `'sword_shield'`
5. `martelo`, `machado-duplo`, `espada-longa` (e aliases `hammer`, `great_sword`, `double_axe`): `'heavy_2h'`
6. `espada`, `espada-curta`, `adaga`, `machado` (e aliases do motor): `'sword_1h'`
7. `pergaminho-feitico`, `pergaminho-encantamento`, `pergaminho`, `grimorio`, `grimorio-azul`, `tocha`, `bilis-de-dragao` (e aliases de feitiços/encantamentos do motor): `'magic'`
8. Qualquer ID desconhecido: `'unarmed'`

## Convenção de clipes e fallback

- **Clipes base (11)**: `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`.
- **Clipes modulares por postura (28)**: `repouso_<stance>`, `andar_<stance>`, `correr_<stance>`, `atacar_<stance>` para todas as 7 posturas nos 6 GLBs de heróis.
- **Clipes dedicados por armamento/uso (9 adicionais)**: `atacar_dagger`, `atacar_dual_dagger`, `atacar_great_sword`, `atacar_axe`, `atacar_hammer`, `atacar_hand_crossbow`, `atacar_torch`, `magia_magic`, `magia_scroll` (somando 48 clipes por herói junto com `atacar_bow` e `atacar_crossbow`).
- **Ordem de resolução (`resolveWeaponClipName`)**:
  1. Clipe específico do sub-armamento ativo (ex.: `atacar_dual_dagger` para duas adagas, `atacar_dagger`, `atacar_great_sword`, `atacar_axe`, `atacar_hammer`, `atacar_hand_crossbow`, `atacar_torch`, `magia_scroll`, `magia_magic`) se existir no GLB.
  2. `<base>_<stance>` via `resolveClipNameForStance`.
  3. Para `sword_shield`, tenta `<base>_sword_1h` antes do fallback base.
  4. `<base>` (compatibilidade total com os 12 zumbis/necromante e GLBs legados).
  5. Fallbacks existentes (`RUNNING -> andar`, `CASTING/OPENING -> atacar`, `repouso`, primeiro clipe disponível).

## Regras

- Clipes de ciclo (`repouso`, `andar`, `correr` e prefixos `repouso_*`, `andar_*`, `correr_*`) rodam em loop com `idlePhaseOffsetSec` determinístico para evitar sincronização artificial em hordas.
- Clipes pontuais (`atacar`, `dano`, `abrir`, `magia` e variantes `atacar_*`/`magia_*`) rodam uma vez e retornam automaticamente para `IDLE` já respeitando o armamento/postura atual.
- `setEquippedItems(equippedItemIds, { fadeInSec? })` atualiza os itens empunhados e a postura derivada, priorizando clipes específicos do armamento em ações futuras e fazendo cross-fade suave em `IDLE`/`WALKING`/`RUNNING`.
- `setStance(stance, { fadeInSec? })` faz cross-fade suave quando em `IDLE`, `WALKING` ou `RUNNING`; durante ações pontuais apenas atualiza `currentStance` para o próximo retorno a `IDLE`; em `DYING`/`DEAD` preserva a pose de morte sem interrompê-la.
- `morrer` trava na pose final (`clampWhenFinished = true`) sem deslocar a miniatura para outra zona.
- Compatível com `frameloop="demand"`: atualiza via `delta` em segundos clamped em `0.05s`.
