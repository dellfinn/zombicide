# Inimigos em GLB

![Abominação, Necromante e Aberração, na mesma escala](grupo.jpg)

| Arquivo | Uso sugerido | Altura | Ossos | Triângulos |
| --- | --- | ---: | ---: | ---: |
| [abominacao.glb](abominacao.glb) | abomination | 2,52 m | 19 | 26.712 |
| [necromante.glb](necromante.glb) | necromancer | 1,88 m | 20 | 41.666 |
| [aberracao.glb](aberracao.glb) | variante de abomination | 2,53 m | 23 | 27.760 |

A Abominação segue a miniatura enviada, sem chapéu. O Necromante tem crânio marcado, colar de chifres e manto em camadas. A Aberração é uma opção artística com duas foices dorsais, sem novo tipo de peça ou regra. As costas e outras áreas ocultas são interpretações. O Necromante da Mint continua intacto.

## Encaixes para o Kaique

Carregue a raiz completa com GLTFLoader. Os três modelos usam metros, frente em +Z, eixo vertical +Y e origem entre os pés. O objeto Base é independente e fica abaixo de Y = 0. Oculte-o se a cena criar sua própria base.

Cajado e Caveira ficam soltos ao lado do Necromante no arquivo. Oculte esses objetos antes de calcular o enquadramento do corpo. Para equipar, use RightHand para o cajado e LeftHand para a caveira. Ajuste as transformações locais após mover cada objeto. A imagem mostra uma sugestão de posicionamento.

Os GLBs contêm texturas e esqueleto com pesos, sem clipes de animação ou controle de dedos. Teste de carregamento e rotação dos braços realizado no Three.js, fora da partida.
