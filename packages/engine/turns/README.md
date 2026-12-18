# Máquina de Turnos e Lobby (`packages/engine/turns`)

## Responsabilidade

Controlar assentos persistentes por `sessionId` (independente de `socket.id`), prontidão no lobby, início único com embaralhamento e distribuição sem duplicatas e transições explícitas de fase (`lobby` → `player_turn` → `enemy_turn` → `round_end` → `ended`) (C04/C05).

## Invariantes

1. `startMatch` distribui exemplares físicos distintos uma única vez; repetir o início falha com `MATCH_ALREADY_STARTED` sem redistribuir cartas.
2. Reconectar um `sessionId` existente preserva o assento e o inventário sem redistribuir cartas.
3. Comandos fora do turno ou incompatíveis com a fase falham sem alterar `revision`.
4. Após `finishMatch`, nenhuma transição muta a partida.

## Testes

```sh
deno test --no-config packages/engine/turns/tests/
```
