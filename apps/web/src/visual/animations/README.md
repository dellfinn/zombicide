# Módulo `visual/animations/`

Controlador de animações esqueléticas (`CharacterAnimationController`) baseado em `THREE.AnimationMixer` para os 20 arquivos GLB em `previews/animacoes/` (125 clipes), agora com resolução orientada a postura (`EquipmentStance`).

## Estados visuais
`IDLE` (`repouso`), `WALKING` (`andar`), `RUNNING` (`correr`), `ATTACKING` (`atacar`), `TAKING_DAMAGE` (`dano`), `DYING` (`morrer`), `DEAD` (`morrer` travado no último quadro), `OPENING` (`abrir`), `CASTING` (`magia`).

## Posturas de equipamento (`EquipmentStance`)
`unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`.

A função pura `resolveEquipmentStance(equippedItemIds?)` determina a postura de forma determinística e case-insensitive seguindo esta precedência:
1. Lista vazia ou apenas itens não-mão (armaduras, comida, flecha/virote): `'unarmed'`
2. `arco-curto`, `arco-longo`: `'bow'`
3. `besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`: `'crossbow'`
4. `escudo` (sozinho ou combinado com arma 1M): `'sword_shield'`
5. `martelo`, `machado-duplo`: `'heavy_2h'`
6. `espada`, `espada-curta`, `adaga`, `machado`: `'sword_1h'`
7. `grimorio`, `grimorio-azul`, `pergaminho`, `tocha`, `bilis-de-dragao`: `'magic'`
8. Qualquer ID desconhecido: `'unarmed'`

## Convenção de clipes e fallback
- Clipes base: `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`.
- Clipes modulares por postura: `<base>_<stance>` (ex.: `repouso_bow`, `atacar_bow`, `andar_bow`).
- Ordem de resolução (`resolveClipNameForStance`):
  1. `<base>_<stance>` se existir no GLB.
  2. Para `sword_shield`, tenta `<base>_sword_1h` antes do fallback base.
  3. `<base>` (compatibilidade total com os 12 zumbis e GLBs antigos).
  4. Fallbacks existentes (`RUNNING -> andar`, `CASTING/OPENING -> atacar`, `repouso`, primeiro clipe disponível).

## Regras
- Clipes de ciclo (`repouso`, `andar`, `correr` e prefixos `repouso_*`, `andar_*`, `correr_*`) rodam em loop com `idlePhaseOffsetSec` determinístico para evitar sincronização artificial em hordas.
- Clipes pontuais (`atacar`, `dano`, `abrir`, `magia`) rodam uma vez e retornam automaticamente para `IDLE` já respeitando a postura atual (`currentStance`).
- `setStance(stance, { fadeInSec? })` faz cross-fade suave quando em `IDLE`, `WALKING` ou `RUNNING`; durante ações pontuais apenas atualiza `currentStance` para o próximo retorno a `IDLE`; em `DYING`/`DEAD` preserva a pose de morte sem interrompê-la.
- `morrer` trava na pose final (`clampWhenFinished = true`) sem deslocar a miniatura para outra zona.
- Compatível com `frameloop="demand"`: atualiza via `delta` em segundos clamped em `0.05s`.
