# Vigília de Cinzas · escopo

Cooperativo medieval original para navegador. O grupo mantém as luzes da vila acesas enquanto abre uma rota de fuga. A primeira entrega valida a leitura de três mapas vistos do alto. O primeiro ciclo jogável proposto cobre uma missão com dois navegadores até o desfecho.

Para implementar, leia apenas a linha do cartão em [casos.md](casos.md) e o README do módulo afetado. A tabela é um plano de aceitação. O código e os testes indicam o estado efetivo.

## Referência consultada

[Manual de Black Plague em português](https://tablegames.com.br/wp-content/uploads/2017/10/zombicide_black_plague_manual_table_games.pdf). As páginas impressas 3 e 4 permitem conferir a escala do material físico.

| Grupo         | Contagem da referência                                                         |
| ------------- | ------------------------------------------------------------------------------ |
| Mapas         | 9 peças de dois lados                                                          |
| Sobreviventes | 6 miniaturas e 6 planilhas                                                     |
| Inimigos      | 35 lerdos, 14 balofos, 14 corredores, 1 abominação e 1 necromante, total de 65 |
| Minicartas    | 71 de equipamento e 54 de inimigos, total de 125                               |
| Acessórios    | 68 fichas, 6 dados, 6 bases e 48 pinos                                         |

Essas quantidades servem para estimar carga visual e testar limites. O catálogo do protótipo tem valores próprios. O manual lista os componentes e mostra exemplos. Ele não fornece uma digitalização individual completa das cartas nem modelos tridimensionais das peças. O repositório usa elementos visuais originais.

| Páginas | Decisão de projeto                                                           | Cartões            |
| ------- | ---------------------------------------------------------------------------- | ------------------ |
| 6–8     | Separar preparação, turnos e encerramento                                    | C04, C05, C11      |
| 9–11    | Usar conexões explícitas entre zonas e testar a visão separadamente          | C01, C06           |
| 12–17   | Identificar cada exemplar de carta e exibir equipamento e progresso na ficha | C03, C04, C07, C13 |
| 18–28   | Separar decisão do jogador, comportamento dos inimigos e limite da reserva   | C05–C10            |
| 32–35   | Validar alcance antes de sortear o resultado                                 | C08                |
| 38–50   | Carregar objetivos com o cenário                                             | C11, C13           |

Os níveis 1, 2 e 3 são cenários próprios. A pressão durante a partida é outra variável. Aumentar a pressão não troca o mapa.

[Controle das 125 cartas](cartas.csv) · [Modelo Excel](cartas.xlsx) · [Como preencher](../CONTRIBUTING.md#preencher-o-acervo-de-black-plague)

[Galeria bilíngue](galeria.csv) · 56 registros de Patrick Galbraith. Os 32 títulos da caixa básica correspondem por nome a 67 exemplares locais. Confira as versões iniciais antes de validar a imagem. Os 24 títulos restantes têm traduções sugeridas e ficam fora da caixa básica. Os links abrem referências externas.

[Prompt mestre e sequência de entregas](MASTER_PROMPT.md) · Comece pelo PR de navegação C06 e consulte a etapa atual nos próximos PRs.
