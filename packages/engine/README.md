# Motor de regras (`@vigilia/engine`)

Motor puro em TypeScript (sem DOM, React, Three.js, Socket.IO ou banco de dados), determinístico e com estado serializável em JSON.

## Como testar e verificar tipos

```sh
npm test -w packages/engine
npm run build -w packages/engine
```

Com Deno:

```sh
deno test --no-config --allow-read --allow-write --allow-env \
  packages/engine/engine.test.ts \
  packages/engine/navigation/tests/ \
  packages/engine/board/tests/ \
  packages/engine/view/tests/ \
  packages/engine/benchmark/tests/ \
  packages/engine/inventory/tests/ \
  packages/engine/combat/tests/ \
  packages/engine/enemies/tests/ \
  packages/engine/spawning/tests/ \
  packages/engine/characters/tests/ \
  packages/engine/missions/tests/ \
  packages/engine/turns/tests/ \
  packages/engine/persistence/tests/ \
  apps/server/persistence.test.ts
```

## Módulos implementados

| Módulo                                  | Cartão                | Responsabilidade                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.ts`                             | Entrega A (`C05/C06`) | Estado principal da partida (`createGame`, `join`, `leave`, `act`, `snapshot`), controle de turno, configuração `settings.autoEndTurnWhenOutOfActions` (ativada por padrão, alterável via `update_settings`), fase, revisão monotônica, idempotência (`commandId`) e integração direta com `navigation/`. |
| [`board/`](board/README.md)             | Entrega C (`C01/C02`) | Montador modular de peças físicas × zonas internas com 4 rotações (`0°/90°/180°/270°`), encaixe de conectores opostos e compilação para `NavigationGraph`.                                                                                                                                                |
| [`view/`](view/README.md)               | Entrega D (`C02/C03`) | Seletores puros de ViewModel (`projectBoardView`, `projectCharacterSheet`, `explainCommandRejection`) com destaque de destinos, contagem de aglomerações e ficha completa.                                                                                                                                |
| [`benchmark/`](benchmark/README.md)     | `C14`                 | Gerador sintético de 71 peças e 125 cartas e benchmark de 10 trocas consecutivas de cenário (acompanha `tests/benchmark-c14.spec.ts`).                                                                                                                                                                    |
| [`turns/`](turns/README.md)             | `C04/C05`             | Assentos persistentes (`sessionId`), lobby, prontidão, início único sem redistribuição e máquina de fases (`lobby` → `player_turn` → `enemy_turn` → `round_end` → `ended`).                                                                                                                               |
| [`navigation/`](navigation/README.md)   | `C06`                 | Grafo de zonas, conexões, movimentação, portões/paredes, pathfinding (BFS/Dijkstra) e linha de visão.                                                                                                                                                                                                     |
| [`equipment/`](equipment/README.md)     | `C07`                 | Definições estáticas (`ItemDefinition`), exemplares únicos (`ItemInstance`) e baralho imutável com pilha de descarte.                                                                                                                                                                                     |
| [`inventory/`](inventory/README.md)     | `C07`                 | Busca, equipamento (mãos/armadura), desequipamento, descarte, trocas atômicas e checagem de conservação de exemplares.                                                                                                                                                                                    |
| [`random/`](random/README.md)           | `C08`                 | Aleatoriedade injetável (`RandomSource`), PRNG determinístico (`createSeededRandom`) e rolagem de dados (`rollDice`).                                                                                                                                                                                     |
| [`combat/`](combat/README.md)           | `C08`                 | Resolução de ataques consumindo `navigation/` (alcance/visão) e `random/`, sem consumir sorteio em alvos inválidos e devolvendo inimigos derrotados uma única vez à reserva.                                                                                                                              |
| [`enemies/`](enemies/README.md)         | `C09`                 | Ativação determinística da horda consumindo `navigation/findShortestPath`, com desempate pelo menor `ZoneId`.                                                                                                                                                                                             |
| [`spawning/`](spawning/README.md)       | `C10`                 | Controle de estoque finito por tipo de inimigo, políticas de esgotamento e conservação de miniaturas.                                                                                                                                                                                                     |
| [`missions/`](missions/README.md)       | `C11/C13`             | Sistema de missões orientado a dados (cenários 1–3: farol e saída, escolta da carroça, dois faróis ativos), validação pré-início, vitória antes de derrota e bloqueio pós-encerramento.                                                                                                                   |
| [`characters/`](characters/README.md)   | `C13`                 | `CharacterDefinition` vs `CharacterState`, progressão de XP/nível de perigo, habilidades declarativas por gatilho e pressão da vila ao perder luzes sem mudar de cenário.                                                                                                                                 |
| [`persistence/`](persistence/README.md) | `C12`                 | Serialização/desserialização versionada (`SCHEMA_VERSION = 1`) e `createTrackedSeededRandom` para retomar partidas após reinício sem repetir sorteios (com `apps/server/persistence.ts`).                                                                                                                 |
