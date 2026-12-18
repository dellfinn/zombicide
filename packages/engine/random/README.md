# Dados e Aleatoriedade (`packages/engine/random`)

## Responsabilidade

Fornecer abstração de aleatoriedade injetável (`RandomSource`), PRNG determinístico (`createSeededRandom`) e serviço de rolagem de dados (`rollDice`) totalmente independente de navegador ou física visual.

## Contratos públicos

- `createSeededRandom(seed): RandomSource`
- `rollSingleDie(sides, random): number`
- `rollDice(count, random, options?): DiceRollResult`

## Invariantes

1. Nunca chama `Math.random` internamente; toda aleatoriedade é injetada.
2. `callsMade` registra exatamente quantas vezes `random` foi invocado.
3. Mesma semente e mesma sequência de chamadas sempre produzem resultados idênticos.

## Testes

```sh
deno test --no-config packages/engine/combat/tests/
```
