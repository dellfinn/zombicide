# Módulo `visual/animations/`

Controlador de animações esqueléticas (`CharacterAnimationController`) baseado em `THREE.AnimationMixer` para os 20 arquivos GLB em `previews/animacoes/` (125 clipes).

## Estados visuais
`IDLE` (`repouso`), `WALKING` (`andar`), `RUNNING` (`correr`), `ATTACKING` (`atacar`), `TAKING_DAMAGE` (`dano`), `DYING` (`morrer`), `DEAD` (`morrer` travado no último quadro), `OPENING` (`abrir`), `CASTING` (`magia`).

## Regras
- Clipes de ciclo (`repouso`, `andar`, `correr`) rodam em loop com `idlePhaseOffsetSec` determinístico para evitar sincronização artificial em hordas.
- Clipes pontuais (`atacar`, `dano`, `abrir`, `magia`) rodam uma vez e retornam automaticamente para `IDLE`.
- `morrer` trava na pose final (`clampWhenFinished = true`) sem deslocar a miniatura para outra zona.
- Compatível com `frameloop="demand"`: atualiza via `delta` em segundos clamped em `0.05s`.
