# Regras experimentais

`engine.ts` contém a lógica base da partida, sem rede ou renderização. `npm test -w packages/engine`.

- createGame aceita gerador aleatório para testes. 24 cartas, quatro de cada item, e 12 inimigos. Valores originais provisórios.
- join distribui duas cartas a cada participante (até quatro). leave devolve cartas ao fim do baralho.
- act valida jogador ativo e revisão. draw compra uma vez por turno. end passa a vez e coloca um inimigo nas zonas 0, 2, 8, 6 em ciclo até esgotar a reserva.
- Cada alteração incrementa revision. Preserve cartas e inimigos totais. Exponha apenas snapshot.

## Módulos isolados

- `navigation/`: motor puro e isolado de zonas, conexões, movimentação, portões, paredes, pathfinding e linha de visão (C06). A integração com `engine.ts` fica reservada para a Entrega A (`C05/C06`). Consulte [`navigation/README.md`](navigation/README.md).
