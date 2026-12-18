# Referências do tabuleiro · C01

Abra a imagem da face antes de modelar. Use a orientação do arquivo para comparar. A rotação na missão é uma transformação separada.

| Face | Fonte | O que conferir |
|---|---|---|
| 1R | [1200 × 1200](1R_BP.webp) | Oficina de madeira acima à esquerda, rua transversal, barricada e dois cômodos na parte inferior direita. |
| 1V | [349 × 282](BP-tile-1V-349x282.webp) | Recorte com salão à direita. |
| 6R | [349 × 282](BP-tile-6R-349x282.webp) | Recorte com cômodo central. |
| 2R | [349 × 282](BP-tile-2R-349x282.webp) | Recorte com rua central e interiores nas laterais. Falta a parte inferior. Manter a proporção e aguardar a face inteira para validar os encaixes. |
| 3R | [500 × 500](85f8061d5d22f9ce47e444469fb684d4.jpg) | Rua vertical, tapetes e cama à esquerda, piso danificado à direita. |
| 5R | [500 × 500](5e5e1380faa77fd9c7ccda74223a91ff.jpg) | Rua em T com saída inferior, correntes no alto e dois cômodos nos cantos inferiores. |

Os arquivos asdasdassdaas.webp e asdasdasasdasd.jpg duplicam respectivamente 1R e 5R. GUF036 não tem identificação confirmada para as missões selecionadas.

## Aceite visual

1. Compare em vista ortográfica superior, sem miniaturas ou realces, com a borda da peça alinhada à referência.
2. Confira por sobreposição os limites das ruas, paredes, vãos, pisos, sombras e objetos. Diferencie cada zona interna da peça física. Mantenha os interiores à vista.
3. Verifique o encaixe das saídas nas quatro rotações. Registre o arquivo, a orientação e uma captura da comparação no PR.
4. Ao melhorar a resolução, conserve desenho, proporções, cores e numeração. Marque detalhes ilegíveis como pendentes. Não acrescente decoração nem preencha recortes por suposição.

## Referências completas usadas apenas localmente

As dez imagens integrais de 500 × 500 px da [galeria da editora](https://www.zombicide.com/black-plague/) cobrem as sete ausências (3V, 4V, 7V, 8R, 8V, 9R e 9V) e substituem os três recortes (1V, 2R e 6R). Links individuais em [fontes](../../docs/fontes.md#peças-citadas-na-galeria). As faces integrais já existentes (1R, 3R e 5R) não são substituídas. Comparei as rotações visualmente com os diagramas do manual, páginas 39–43, alinhando fachadas e ruas; o mapa usa as seguintes rotações horárias em ordem de leitura:

| Missão | Ângulos |
|---|---|
| 0 | 90°, 90° |
| 1 | 270°, 180°, 90°, 90° |
| 2 | 270°, 90°, 0°, 180° |
| 3 | 0°, 270°, 0°, 270°, 270°, 0° |
| 4 | 270°, 0°, 0°, 0°, 180°, 0° |

A pasta ignorada `references/map/local-official/` aceita arquivos quadrados chamados pelo ID da face, como `8R.webp`. O servidor Vite, quando limitado ao loopback, oferece as imagens somente em desenvolvimento na mesa 3D e no acervo 2D. Reinicie o Vite quando mudar o conjunto de imagens. As rotações acima correspondem ao acervo 2D fiel ao manual; a mesa 3D conserva os cenários próprios e seus encaixes de jogabilidade. Para visualizar as referências em uma cópia autorizada, rode `cd apps/web && ../../node_modules/.bin/vite --host 127.0.0.1`. O modo de comparação `?referencias=base` mantém a disponibilidade do acervo versionado. O build de produção não inclui os arquivos locais. A importação manual na própria aba continua funcionando e tem precedência sobre as demais fontes.

A [política de propriedade intelectual ligada pela editora](https://www.zombicide.com/legal-information/) não estabelece permissão para incorporar as peças originais em um jogo online. Não publique estas referências no repositório, na hospedagem ou nas exportações sem autorização do titular. Não houve geração de arte substituta.
