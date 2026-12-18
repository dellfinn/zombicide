# C05 · Sala
Monte `useGameRoom(room)` uma vez por jogador. `state` é o snapshot do servidor. `id` é o socket atual. Verifique `online`, `active`, `pending` e `error`. Envie `move(to)`, `openDoor(doorId)`, `draw()` ou `end()`. O retorno verdadeiro indica envio. A confirmação chega no snapshot. Consuma `events` e chame `ackEvents(revision)` após animar todos os eventos daquela revisão.

O adaptador ignora revisões antigas e bloqueia envio simultâneo. Após 10 segundos indica falta de resposta sem reenviar. A reconexão automática ou via `reconnect()` entra como novo assento. Recuperar o mesmo personagem, preservar sua mão e retomar a sessão dependem do backend.

Teste na raiz com `npx tsx --test apps/web/src/network/session.test.mjs`.
