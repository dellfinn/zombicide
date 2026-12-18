# Reforços e Estoque Finito (`packages/engine/spawning`)

## Responsabilidade

Controlar o estoque físico de miniaturas por tipo de inimigo, garantindo conservação rigorosa e políticas explícitas de esgotamento (C10).

## Contratos públicos

- `createSpawnState(initialCountsByType)`
- `resolveSpawn(state, request)`
- `returnSpawnedEnemyToReserve(state, enemyId)`
- `removeSpawnedEnemyPermanently(state, enemyId)`
- `checkPoolConservation(state)`

## Invariantes

1. `initialTotal === available + onBoard + specialReserve + permanentlyRemoved` para todos os tipos.
2. Nunca cria cópias extras além de `available`; nenhum campo pode ficar negativo.
3. Em falta de estoque, emite `SPAWN_SHORTAGE` (e `EXTRA_ACTIVATION_TRIGGERED` quando `exhaustionPolicy === 'partial_and_extra_activation'`).

## Testes

```sh
deno test --no-config packages/engine/spawning/tests/
```
