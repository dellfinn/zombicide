# Massa Sintética e Benchmark (`packages/engine/benchmark`)

## Responsabilidade

Fornecer gerador determinístico de carga sintética (**71 peças** — 6 sobreviventes e 65 inimigos — e **125 cartas** — 71 equipamentos `E01`–`E71` + 54 entradas `Z01`–`Z54`) e rotina de verificação de 10 trocas consecutivas de cenário sem acúmulo de objetos (C14).

## Contratos públicos

- `generateSyntheticStressDataset(): SyntheticStressDataset`
- `runScenarioSwitchBenchmark(switches = 10): ScenarioSwitchMetrics`

## Testes

```sh
deno test --no-config packages/engine/benchmark/tests/
```

Para medição real no navegador (tempo de quadro e memória após 10 trocas de cenário), rode com `npm run dev` ativo:

```sh
npx playwright test tests/benchmark-c14.spec.ts
```
