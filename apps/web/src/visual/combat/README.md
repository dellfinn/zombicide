# C08 · Combate visual

CombatPanel recebe CombatState, playerId, attackerId, pending e onAttack(command). A prévia chama validateAttack do motor. O servidor precisa validar novamente e resolver a ação. O protocolo atual ainda não fornece esse estado ou comando.

CombatEffects recebe queue com objetos Cue de ID único, evento confirmado e efeito opcional (melee, magic, fire ou ranged). O pai remove a cabeça ao receber onDone(id). Use reducedMotion para apresentação curta. A fila mostra efeitos no painel, sem criar objetos no mapa.

Rodar na raiz `npx tsx --test apps/web/src/visual/combat/events.test.mjs`.
