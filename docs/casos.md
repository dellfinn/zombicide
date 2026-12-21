# Cartões de implementação

Trabalhe por incremento, em ordem de dependência. Cada linha descreve uma tarefa e um teste de aceite. Os critérios abaixo incluem funcionalidades futuras. Antes de concluir um cartão, execute o teste correspondente e registre o contrato alterado no README local.

## I · Ler o tabuleiro no navegador

| ID  | Tarefa                                    | Aceite                                                                                                                                             |
| --- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01 | Web · alternar mapas 1–3                  | Trocar 1 → 2 → 3 → 1 restaura a primeira disposição sem acumular objetos. Cada zona de 0 a 8 tem identidade estável em ordem de leitura.           |
| C02 | Web · selecionar zona e inspecionar peças | Após zoom, o clique realça a zona sob o cursor. Arrastar a câmera preserva a seleção. Uma zona cheia informa a quantidade mesmo com sobreposição.  |
| C03 | Web · consultar ficha e cartas            | Selecionar dois personagens sucessivos troca retrato, equipamento e indicadores. Fechar a ficha preserva o mapa. Conferir no celular e no desktop. |

## II · Preparar uma sala

| ID  | Tarefa                                                     | Aceite                                                                                                                                                        |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C04 | Motor + servidor · embaralhar e distribuir automaticamente | Dois participantes recebem exemplares distintos. Repetir o início não distribui outra vez. Pilha, mãos, itens equipados e descarte totalizam o catálogo.      |
| C05 | Web + servidor · entrar pelo código e iniciar a rodada     | Em duas abas, ambas veem a mesma rodada e jogador ativo. Uma terceira aba em outra sala não recebe os eventos. Um comando fora do turno não altera a revisão. |

## III · Jogar um turno

| ID  | Tarefa                                      | Aceite                                                                                                                                                                             |
| --- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C06 | Motor · mover entre zonas e abrir portões   | Com o portão fechado, atravessar falha sem custo. Abrir atualiza a conexão dos dois lados. Uma parede continua bloqueando a visão.                                                 |
| C07 | Motor · buscar, equipar, trocar e descartar | Uma carta trocada sai da origem e chega a um único destino. Recusar uma troca por falta de espaço preserva as duas mãos. Com pilha e descarte vazios, a busca informa esgotamento. |
| C08 | Motor + web · resolver ataque               | Um alvo fora do alcance não consome sorteio. Com sorteio controlado, os dois clientes exibem o mesmo resultado. O inimigo derrotado volta uma única vez à reserva.                 |

## IV · Completar uma missão

| ID  | Tarefa                                       | Aceite                                                                                                                                                                                                 |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C09 | Motor · ativar a horda após o último jogador | Cada inimigo já presente age uma vez. Se não puder atacar, segue o caminho aberto mais curto até uma luz acesa. Empate favorece o menor ID. Sem caminho, permanece onde está.                          |
| C10 | Motor · resolver reforços por tipo           | Testar estoque zero, pedido igual ao saldo e pedido acima do saldo. Nunca criar cópias extras. A soma em campo e na reserva permanece constante por tipo.                                              |
| C11 | Motor + web · encerrar o primeiro cenário    | Acender o farol central e levar o grupo à saída conclui a missão. Se todas as luzes se apagarem ao fim da rodada, registrar derrota. Resolver a vitória primeiro e bloquear comandos após o resultado. |
| C12 | Servidor · restaurar a partida               | Persistir cenário, revisão, turnos, ordem das pilhas, reservas e sorteios. Após reinício do servidor, retomar a mesma rodada sem redistribuir cartas.                                                  |

## V · Expandir

| ID  | Tarefa                                                | Aceite                                                                                                                                                                                                                           |
| --- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C13 | Conteúdo + motor · diferenciar objetivos e progressão | No nível 2, escoltar uma carroça entre dois pontos iluminados. No 3, manter dois faróis ativos por uma rodada. Validar caminhos e recursos iniciais. A pressão cresce ao perder uma luz e aparece na ficha sem mudar de cenário. |
| C14 | Web · medir legibilidade e custo gráfico              | Usar dados sintéticos de 71 peças e 125 cartas. Registrar dispositivo, resolução, tempo de quadro e memória após dez trocas de cenário. Conferir se a contagem volta ao valor inicial.                                           |
