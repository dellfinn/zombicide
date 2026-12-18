# Silas em pose A

[Baixar o visualizador 3D](https://github.com/dellfinn/zombicide/raw/refs/heads/feat/silas-preview/previews/silas/girar.html) · [Baixar o GLB](https://github.com/dellfinn/zombicide/raw/refs/heads/feat/silas-preview/previews/silas/silas.glb)

Abra o HTML baixado em um navegador com WebGL 2. O arquivo já contém o modelo e o Three.js. Arraste para girar, use a roda ou a pinça para aproximar e selecione **Equipamentos** para ver espada, arco e aljava ao lado do corpo.

| Frente | Perfil |
| --- | --- |
| ![Frente](frente.jpg) | ![Perfil](perfil.jpg) |
| Costas | Três quartos |
| ![Costas](costas.jpg) | ![Três quartos](tres-quartos.jpg) |

## Arquivo de revisão

- A silhueta, o traje em camadas e a espada seguem a miniatura enviada. Cores e materiais seguem a segunda imagem. As costas, o arco e a aljava são reconstruções interpretativas.
- A figura mede cerca de 1,90 m. A origem fica entre os pés no nível das solas. O eixo Y aponta para cima no GLB. A base se estende abaixo do solo.
- Uma malha com pesos e esqueleto humanoide de 21 ossos, incluindo dois da capa. Sem clipes de animação, articulação individual dos dedos ou simulação de tecido. As deformações em movimentos amplos ainda precisam de revisão.
- Objetos independentes `Base`, `Espada`, `Arco` e `Aljava`. Os acessórios estão soltos para inspeção. Pivôs nas empunhaduras e no centro da aljava.
- 67.636 triângulos no conjunto, 15 texturas incorporadas. Materiais com cor texturizada, rugosidade e metalicidade constantes por material. Prévia de uma figura, sem teste de desempenho em uma partida com várias peças.
- Rosto e mãos adaptados da [base anatômica CC0 do MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) com [morfologia masculina](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/targets/macrodetails/caucasian-male-young.target). Demais peças modeladas para esta prévia.

Para poupar contexto, leia somente este README. O HTML é gerado e inclui dados binários codificados. A prévia não altera o jogo.
