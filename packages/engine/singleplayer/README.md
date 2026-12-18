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
