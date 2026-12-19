# Inimigos e IA da Horda (`packages/engine/enemies`)

## Responsabilidade

Executar a ativação determinística dos inimigos ao fim da rodada dos jogadores, consumindo `navigation/findShortestPath` sem duplicar regras de grafo (C09).

## Contratos públicos

- `activateHorde(state: HordeState): HordeActivationResult`
- Tipos: `EnemyDefinition`, `EnemyState`, `SurvivorTarget`, `HordeState`, `EnemyAction`, `EnemyDecision`.

## Invariantes

1. Cada inimigo vivo presente no início da ativação age exatamente uma vez (em ordem crescente por `EnemyState.id`).
2. Prioridade por passo: atacar sobrevivente vivo na mesma zona (menor ID) → apagar luz na mesma zona → mover 1 zona pelo menor caminho aberto até uma luz acesa ou sobrevivente → permanecer parado se não houver caminho aberto.
3. Empate de distância favorece o menor `ZoneId` lexicográfico.
4. Execução 100% determinística e imutável (não altera `HordeState` de entrada).

## Dependências

- `packages/engine/navigation/`

## Testes

```sh
deno test --no-config packages/engine/enemies/tests/
```

Com `noiseByZone` informado pelo solo, o deslocamento prioriza grupos visíveis e, na ausência deles, as zonas mais barulhentas. Cada sobrevivente vivo acrescenta uma unidade ao barulho. Empates continuam determinísticos por distância e ID. Sem esse campo, preserva-se a busca por luzes e sobreviventes do cenário.
