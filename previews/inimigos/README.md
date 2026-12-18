# Inimigos em GLB

![Lerdo, Corredor e Balofo](horda.jpg)

![Abominação, Necromante e Aberração, na mesma escala](grupo.jpg)

| Arquivo | Uso sugerido | Altura | Ossos | Triângulos |
| --- | --- | ---: | ---: | ---: |
| [lerdo.glb](lerdo.glb) | walker | 1,75 m | 19 | 22.410 |
| [corredor.glb](corredor.glb) | runner | 1,50 m | 19 | 16.022 |
| [balofo.glb](balofo.glb) | fatty | 1,89 m | 19 | 18.996 |
| [abominacao.glb](abominacao.glb) | abomination | 2,52 m | 19 | 26.712 |
| [necromante.glb](necromante.glb) | necromancer | 1,88 m | 20 | 41.666 |
| [aberracao.glb](aberracao.glb) | variante de abomination | 2,53 m | 23 | 27.760 |

O Lerdo com a gola de tecido, o Corredor encapuzado e o Balofo de barriga exposta seguem três miniaturas da foto. As cores são interpretações. Cada GLB usa uma textura embutida e um material compartilhado pelo corpo e pela base. O Corredor está em pose de corrida. A altura da tabela mede cada peça na pose gravada, sem a base. Os modelos anteriores na pasta pública do jogo continuam disponíveis.

A Abominação segue a miniatura enviada, sem chapéu. O Necromante tem crânio marcado, colar de chifres e manto em camadas. A Aberração é uma opção artística com duas foices dorsais, sem novo tipo de peça ou regra. As costas e outras áreas ocultas são interpretações. O Necromante da Mint continua intacto.

## Encaixes para o Kaique

Carregue a raiz completa com GLTFLoader. Os seis modelos usam metros, frente em +Z, eixo vertical +Y e origem entre os pés. O objeto Base é independente e fica abaixo de Y = 0. Oculte-o se a cena criar sua própria base.

Cajado e Caveira ficam soltos ao lado do Necromante no arquivo. Oculte esses objetos antes de calcular o enquadramento do corpo. Para equipar, use RightHand para o cajado e LeftHand para a caveira. Ajuste as transformações locais após mover cada objeto. A imagem mostra uma sugestão de posicionamento.

Os GLBs contêm texturas e esqueleto com pesos, sem clipes de animação ou controle de dedos. Teste de carregamento e rotação dos braços realizado no Three.js, fora da partida.
