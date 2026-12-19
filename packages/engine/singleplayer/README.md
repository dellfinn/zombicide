# Modo Single Player (`packages/engine/singleplayer`)

Controlador puro, determinístico e serializável em JSON para partidas solo (1 a 6 sobreviventes controlados localmente pelo mesmo jogador), sem dependência de DOM, React, Three.js ou Socket.IO.

## Responsabilidade

- **`createSoloMatch(config)`**: cria uma partida jogável com 1–6 sobreviventes únicos, dificuldade (`normal`, `veteran`, `nightmare`) e onda inicial de inimigos respeitando o estoque finito de miniaturas (`checkPoolConservation`) e a conservação de cartas (`checkInventoryConservation`).
- **`dispatchSoloCommand(state, command)`**: executa `move`, `open_door`, `search`, `equip`, `unequip`, `discard`, `attack`, `interact` e `end_turn` com revisão monotônica, RNG rastreável (`rngCallsConsumed`), combate real com armas equipadas e habilidades desbloqueadas, ativação da horda com dano aos sobreviventes e ondas de reforço ao fim de cada rodada.
- **`serializeSoloMatch` / `deserializeSoloMatch`**: serialização versionada (`SOLO_SCHEMA_VERSION = 1`) para salvar e retomar partidas solo localmente.

## Validação

```sh
node --test packages/engine/singleplayer/tests/singleplayer.test.ts
```

## Ações locais e retomada

- O saldo de ações de cada personagem rege também a navegação. Uma rejeição mantém partida, revisão e RNG intactos.
- Uma tentativa válida de porta consome uma ação. `doorAttempt` guarda arma, dados brutos, precisão, acertos e abertura. A falha é uma ação resolvida com `opened: false`. Prioriza a arma de abertura automática nas mãos. Abrir ainda não compra cartas de invasão por cômodo.
- Busca em construção livre de inimigos vivos compra equipamento sem teste de dado. `searchedBy` impede repetição por sobrevivente. `noiseByZone` acumula as fichas por zona, inclusive em falhas de arrombamento. Os dois campos são opcionais nos saves antigos e reiniciam após a ativação da horda.
