# Serialização e Recuperação (`packages/engine/persistence`)

## Responsabilidade

Serializar e validar snapshots versionados de partida (cenário, revisão, turnos, ordem exata das pilhas, reservas por tipo, comandos processados e checkpoint determinístico de RNG) sem acoplar o domínio a disco ou banco de dados (C12).

## Contratos públicos

- `PERSISTENCE_SCHEMA_VERSION`
- `createTrackedSeededRandom(seed, initialCallsConsumed?)`
- `serializeMatchSnapshot(snapshot)`
- `deserializeMatchSnapshot(rawJson)`

## Invariantes

1. Restaurar `rng` a partir de `{ seed, callsConsumed }` retoma a sequência exata sem repetir nenhum sorteio já executado.
2. Payloads corrompidos ou com `schemaVersion` incompatível lançam erro explícito.

## Testes

```sh
deno test --no-config packages/engine/persistence/tests/ apps/server/persistence.test.ts
```
