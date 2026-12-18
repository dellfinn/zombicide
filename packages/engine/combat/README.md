# Sistema de Combate (`packages/engine/combat`)

## Responsabilidade

Resolver ataques corpo a corpo, à distância e mágicos com validação prévia de alcance e linha de visão via `navigation/` e rolagem determinística via `random/` (C08).

## Contratos públicos

- `validateAttack(state, command)`
- `resolveAttack(state, command, random)`
- `COMBAT_ERROR_CODES`

## Invariantes

1. **Validação antes do sorteio**: qualquer ataque inválido (fora do alcance, sem linha de visão, arma não equipada, turno inválido, alvo inexistente/derrotado ou sem ações) faz **0 chamadas** à fonte `random` e preserva o estado anterior.
2. **Reprodutibilidade**: com o mesmo `RandomSource` (ex.: `createSeededRandom(seed)`), dois clientes produzem exatamente o mesmo resultado.
3. **Devolução única à reserva**: um inimigo derrotado sai de `enemies`, entra em `defeatedEnemyIds` e devolve exatamente `+1` à reserva de seu tipo; ataques subsequentes ao mesmo ID falham com `TARGET_ALREADY_DEFEATED`.

## Dependências

- `packages/engine/navigation/`
- `packages/engine/random/`

## Testes

```sh
deno test --no-config packages/engine/combat/tests/
```
