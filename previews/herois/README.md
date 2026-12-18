# Seis sobreviventes em GLB

![Os seis em pose A e na mesma escala](frente.jpg)

[Perfil](perfil.jpg) · [Costas](costas.jpg) · [Três quartos](tres-quartos.jpg) · [Nelly com a espada erguida](nelly.jpg)

| Arquivo | Altura aproximada | Base | Objetos soltos | Triângulos com acessórios |
| --- | ---: | --- | --- | ---: |
| [baldric.glb](baldric.glb) | 1,82 m | amarela | Espada, Cajado | 67.598 |
| [ann.glb](ann.glb) | 1,76 m | laranja | Espada, Espada_2 | 57.050 |
| [silas.glb](silas.glb) | 1,92 m | verde | Espada, Arco, Aljava | 67.636 |
| [nelly.glb](nelly.glb) | 1,75 m | roxa | Espada | 57.054 |
| [samson.glb](samson.glb) | 1,37 m | vermelha | Martelo | 61.466 |
| [clovis.glb](clovis.glb) | 1,88 m | azul | Espada, Espada_2 | 83.084 |

## Para integrar no Three.js

Carregue cada arquivo com GLTFLoader. Mantenha o grupo raiz com o esqueleto e a malha. Para criar cópias animáveis independentes, use SkeletonUtils.clone. Aplique a mesma escala aos seis. O eixo vertical é +Y, a frente é +Z e a origem fica entre as solas. O objeto Base tem 1,08 m de diâmetro e vai de −0,095 m até 0 m. Se for usar outra base, oculte Base.

As armas aparecem ao lado do personagem no GLB. Oculte os objetos soltos pelo nome antes de calcular o enquadramento. Para equipar, coloque a arma sob RightHand ou LeftHand e ajuste a posição e a rotação locais. O pivô fica no cabo. A aljava tem pivô central. A imagem da Nelly mostra uma pose de apresentação com ajuste dos dedos feito só para essa vista.

Todos têm texturas embutidas, pesos e esqueleto de 21 ossos em pose A. Sem clipes de animação, controle dos dedos, simulação de tecido ou LOD. Para cenas com muitas peças, meça o desempenho e considere versões simplificadas. Teste de carregamento e rotação de braço feito no Three.js, fora do jogo.

A modelagem segue as duas referências fornecidas pelo usuário. As costas e partes ocultas são interpretações. Rosto e mãos adaptados da [base anatômica CC0 do MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) com [morfologias do projeto](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data/targets/macrodetails).
