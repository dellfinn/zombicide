# Log de Iterações Visuais — Casas Medievais em Ruínas (`TASK_OUTSKIRTS_01`)

Referência oficial: `references/outskirts/crop_houses.png` (e cena completa `references/outskirts/target_reference.jpeg`).
Orçamento máximo por casa: `<= 2500` triângulos (`OUTSKIRTS_MAX_TRIS["house"]`).
Todos os materiais e rigs de câmera/comparação são importados diretamente de `tools/blender-outskirts/style_kit.py` (com fallback CPU Cycles em runtime no sandbox sem alteração em `style_kit.py`).

## Iteração 1/10 — Blocagem Estrutural e Proporções

### Alterações realizadas
- Criado `tools/blender-outskirts/build_houses.py` com builders modulares para `outskirts_house_ruin_a`, `outskirts_house_ruin_b` e `outskirts_house_ruin_c`.
- Definidas proporções gerais, pivô centralizado em XY e base exatamente em `Z = 0` via `finalize_and_ground()`, usando exclusivamente `build_shared_materials()` e `apply_bevel()`.
- Casa A: base de pedra (`3.0 × 2.2 × 0.85`), andar superior de reboco levemente saliente, empena e telhado duas águas ao longo de X + bloco inicial do alpendre em `-Y`.
- Casa B: volume mais alto e estreito (`2.35 × 2.5 × 2.97` total) com empena triangular destacada em `-Y/+Y` e telhado mais íngreme.
- Casa C: corpo térreo de pedra (`2.7 × 2.0 × 2.02` total), telhado parcial de blocagem e chaminé lateral.

### Contagem de triângulos e métricas (`iter_01`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 228 | 3.44 × 3.01 × 2.59 | -0.0633 | +0.1495 | 0.1063 | PASS / PASS |
| `outskirts_house_ruin_b` | 184 | 2.84 × 2.94 × 2.97 | -0.0691 | +0.1457 | 0.1166 | PASS / PASS |
| `outskirts_house_ruin_c` | 184 | 3.04 × 2.35 × 2.02 | -0.0612 | +0.1291 | 0.1025 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** Proporções globais e silhueta macro dos 3 volumes já se diferenciam bem entre si (casa longa com alpendre, sobrado estreito/alto e cabana baixa com chaminé). Orientação das fachadas em `-Y` e `+X` favorece leitura na câmera isométrica.
- **O que ainda diverge:** Superfícies completamente lisas sem nenhuma leitura arquitetônica medieval — faltam estrutura de enxaimel escuro sobre o reboco, aberturas de colapso no telhado, fileiras de telhas, janelas recuadas, alpendre aberto com pilares e detalhamento de alvenaria/ruína. Na Casa C, o telhado parcial ficou centralizado em vez de ocupar apenas uma metade com a outra aberta.

### Ação planejada para a Iteração 2
- Adicionar estrutura completa de enxaimel (`wood_dark`) sobre o reboco `plaster_aged` nas Casas A e B (pilares de canto, montantes verticais, cintas horizontais, mãos-francesas diagonais e treliça na empena triangular da Casa B), além de embasamento de pedra escalonado (`stone_dark` / `stone_mid`) e deslocamento do telhado da Casa C para a metade `-X`.

## Iteração 2/10 — Estrutura de Enxaimel e Embasamento de Pedra

### Alterações realizadas
- Adicionado helper `add_timber_framing()` e `make_beam()` para gerar enxaimel medieval completo em `wood_dark` sobre `plaster_aged`: cintas horizontais de piso e frechal, pilares de canto, montantes verticais intermediários, mãos-francesas diagonais e treliça de empena (pendural, linha e diagonais em V).
- Adicionado rodapé/plinto em `stone_dark`, alvenaria térrea em `stone_mid` e cinta de balanço (jetty) em `wood_dark` nas Casas A e B.
- Na Casa C, deslocado o telhado intacto e a empena para a metade `-X`, adicionadas vigas frechais, vigas de amarração (`wood_charred`) na metade `+X` e chaminé em dois estágios (base + fuste).

### Contagem de triângulos e métricas (`iter_02`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 740 | 3.46 × 3.00 × 2.66 | -0.0636 | +0.1529 | 0.1069 | PASS / PASS |
| `outskirts_house_ruin_b` | 696 | 2.82 × 2.92 × 3.03 | -0.0698 | +0.1513 | 0.1178 | PASS / PASS |
| `outskirts_house_ruin_c` | 332 | 3.10 × 2.35 × 2.04 | -0.0621 | +0.1285 | 0.1042 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** Salto claro de identidade arquitetônica nas Casas A e B — o contraste entre `wood_dark` e `plaster_aged` já lembra diretamente os sobrados da referência, especialmente a treliça triangular da empena na Casa B. Na Casa C, a separação entre metade coberta e metade exposta já é legível.
- **O que ainda diverge:** Os telhados das Casas A e B ainda são planos inteiros e lisos, sem os buracos de colapso revelando caibros/ripas. Na Casa B, as diagonais da fachada `-Y` ocupam a área onde entrarão as duas janelas. Na Casa C, a metade colapsada ainda tem topo sólido em vez de paredes ocas abertas ao céu.

### Ação planejada para a Iteração 3
- Abrir buracos reais de colapso nos telhados das Casas A (`-Y`) e B (`+X`) usando painéis segmentados ao redor do vão, cavidade escura de sótão e caibros/ripas de madeira expostos (`wood_dark` / `wood_charred`).
- Tornar a metade `+X` da Casa C estruturalmente oca com paredes perimetrais quebradas em degraus e tesoura/caibros expostos.
- Ajustar as diagonais da fachada frontal da Casa B para abrir espaço limpo para as janelas.

## Iteração 3/10 — Colapsos nos Telhados, Caibros Expostos e Interior Oco

### Alterações realizadas
- Substituído `make_roof_planes()` por `make_roof_with_hole()` nas Casas A, B e C, criando aberturas reais de colapso com 4 painéis ao redor do vão, fundo escuro recuado (`wood_charred`), caibros inclinados (incluindo caibros partidos) e ripas/terças horizontais expostas (`wood_dark`).
- Na Casa A e Casa B, empenas separadas nas duas extremidades para garantir profundidade real sob o buraco do telhado; na Casa B, diagonais deslocadas para as laterais deixando a fachada frontal `-Y` livre para janelas.
- Na Casa C, reconstruída a metade `+X` como ruína oca com paredes perimetrais escalonadas, piso interno escuro, cumeeira quebrada projetada, caibros inclinados e viga de amarração partida.

### Contagem de triângulos e métricas (`iter_03`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 816 | 3.50 × 3.03 × 2.67 | -0.0652 | +0.1525 | 0.1098 | PASS / PASS |
| `outskirts_house_ruin_b` | 772 | 2.89 × 2.96 × 3.04 | -0.0700 | +0.1497 | 0.1183 | PASS / PASS |
| `outskirts_house_ruin_c` | 700 | 3.10 × 2.42 × 2.05 | -0.0651 | +0.1200 | 0.1097 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** Os buracos de colapso nas Casas A e B imediatamente capturam a silhueta danificada da referência, com ótima leitura de profundidade no ângulo isométrico. A Casa C ganhou forte identidade de ruína aberta ao céu com tesouras e paredes em degraus.
- **O que ainda diverge:** As águas dos telhados ainda parecem placas lisas e os buracos têm bordas muito retangulares/geométricas (em `crop_houses.png` há fileiras bem marcadas de telhas de ardósia em relevo, bordas dentadas nos buracos e cumeeira com remate/pináculos). Na Casa C há uma pequena fresta vertical no encontro da parede sul com a parede leste (`+X/-Y`).

### Ação planejada para a Iteração 4
- Adicionar fileiras escalonadas de telhas de ardósia em relevo (`roof_slate`) sobre todas as águas de telhado, bordas dentadas irregulares ao redor dos buracos de colapso, cumeeira segmentada irregular, pináculos/remates de empena na Casa A (como em `crop_houses.png`) e corrigir a junta da quina `+X/-Y` da Casa C.

## Iteração 4/10 — Telhas de Ardósia Escalonadas, Cumeeira Irregular e Beirais

### Alterações realizadas
- Adicionadas 5–6 fileiras escalonadas de telhas de ardósia em relevo (`roof_slate`) sobre ambas as águas dos telhados nas 3 casas, com leve inclinação adicional para criar linha de sombra nítida entre fiadas.
- Adicionadas bordas dentadas/irregulares (`jag_l`, `jag_r`) interrompendo as fileiras de telhas ao redor dos buracos de colapso, removendo o aspecto artificialmente retangular.
- Substituída a cumeeira lisa por 5 blocos segmentados irregulares (`RidgeCap`) com variações sutis de altura e ângulo; adicionadas tábuas de beiral (`Fascia`) em `wood_dark` e pináculos de empena (`Finial`) na Casa A, inspirados na casa inferior esquerda de `crop_houses.png`.

### Contagem de triângulos e métricas (`iter_04`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1092 | 3.54 × 3.07 × 2.87 | -0.0657 | +0.1563 | 0.1106 | PASS / PASS |
| `outskirts_house_ruin_b` | 1024 | 2.97 × 3.00 × 3.09 | -0.0701 | +0.1505 | 0.1184 | PASS / PASS |
| `outskirts_house_ruin_c` | 916 | 3.10 × 2.50 × 2.10 | -0.0656 | +0.1237 | 0.1105 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** As fiadas horizontais de ardósia e a cumeeira irregular deram textura arquitetônica imediata aos telhados, visível até na câmera isométrica. Os pináculos na Casa A reforçaram a fidelidade à referência.
- **O que ainda diverge:** As fachadas ainda estão cegas — faltam janelas escuras recuadas com molduras e peitoris (muito marcantes em ambas as casas de `crop_houses.png`), portas de entrada e a substituição do bloco maciço do alpendre da Casa A por um alpendre aberto real com pilares, telhadinho inclinado e degraus.

### Ação planejada para a Iteração 5
- Criar helpers `add_window()` e `add_door()` para inserir vãos escuros recuados (`wood_charred`) com moldura grossa de `wood_dark`, travessas e peitoris nas Casas A, B e C.
- Substituir `A_PorchBlock` por alpendre medieval aberto com 2 pilares, cobertura inclinada de ardósia, degraus e porta recuada, fiel à casa inferior esquerda de `crop_houses.png`.

## Iteração 5/10 — Janelas Recuadas, Portas e Alpendre Aberto

### Alterações realizadas
- Adicionados helpers `add_window()` e `add_door()` gerando vãos escuros recuados (`wood_charred`), ombreiras, vergas, peitoris salientes (`stone_dark`) e caixilhos em cruz (`wood_dark`).
- Casa A: inseridas 3 janelas no andar superior da fachada `-Y`, 1 janela na empena `+X`, 1 janela térrea e substituído o bloco maciço do alpendre por um alpendre medieval aberto com 2 pilares, viga superior, telhadinho inclinado com fiadas de ardósia, porta recuada e degraus.
- Casa B: inseridas 2 janelas superiores destacadas na fachada da empena `-Y`, porta térrea + janela pequena no embasamento e 2 janelas superiores na lateral `+X`.
- Casa C: inserida porta medieval com soleira de pedra e janela recuada na fachada `-Y` da metade intacta.

### Contagem de triângulos e métricas (`iter_05`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1588 | 3.54 × 3.24 × 2.87 | -0.0658 | +0.1523 | 0.1108 | PASS / PASS |
| `outskirts_house_ruin_b` | 1456 | 2.97 × 3.01 × 3.09 | -0.0716 | +0.1521 | 0.1210 | PASS / PASS |
| `outskirts_house_ruin_c` | 1036 | 3.10 × 2.52 × 2.10 | -0.0664 | +0.1238 | 0.1118 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** A leitura das fachadas saltou dramaticamente — o alpendre aberto da Casa A e o par de janelas sob a empena da Casa B refletem diretamente os dois edifícios principais de `crop_houses.png`.
- **O que ainda diverge:** O embasamento de pedra das 3 casas ainda tem quinas retas e paredes térreas lisas, sem pedras de cunhal (quoins), blocos irregulares de alvenaria, entulho caído ou musgo (`stone_moss`) junto ao solo. Na Casa C ainda persiste uma fresta vertical fina na quina `+X/-Y`.

### Ação planejada para a Iteração 6
- Criar helpers `add_corner_quoins()` e `add_rubble_and_moss()` para adicionar pedras de cunhal escalonadas (`stone_dark`/`stone_mid`) em todas as esquinas térreas (selando também a quina `+X/-Y` da Casa C), relevos de alvenaria e blocos caídos com musgo (`stone_moss`) junto ao solo e dentro da ruína da Casa C.

## Iteração 6/10 — Cunhais de Pedra, Alvenaria Irregular e Entulho com Musgo

### Alterações realizadas
- Criados helpers `add_corner_quoins()` e `add_rubble_and_moss()` aplicados às 3 casas.
- Adicionadas fiadas alternadas de pedras de cunhal (`stone_dark`/`stone_mid`) nas quinas visíveis do embasamento de pedra das Casas A, B e C, selando completamente a junção `+X/-Y` da Casa C.
- Adicionados relevos de blocos salientes na alvenaria térrea e conjunto de pedras caídas e blocos com musgo (`stone_moss`) junto ao solo nas 3 casas e no interior aberto da Casa C.

### Contagem de triângulos e métricas (`iter_06`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1828 | 3.60 × 3.24 × 2.89 | -0.0661 | +0.1520 | 0.1113 | PASS / PASS |
| `outskirts_house_ruin_b` | 1672 | 3.02 × 3.10 × 3.11 | -0.0717 | +0.1489 | 0.1212 | PASS / PASS |
| `outskirts_house_ruin_c` | 1264 | 3.37 × 2.58 × 2.12 | -0.0661 | +0.1223 | 0.1113 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** Os cunhais alternados e o musgo na base aterraram as construções no terreno escuro, eliminando o aspecto "flutuante" e a fresta da quina na Casa C. O entulho no interior da Casa C reforça a narrativa de desabamento.
- **O que ainda diverge:** A simetria ainda está um pouco limpa demais nos elementos secundários — faltam sinais de desgaste orgânico (tábuas partidas/inclinadas, barricadas em janelas, chaminé erodida de topo irregular nas Casas B e C, e lascas de ardósia caídas próximas aos colapsos).

### Ação planejada para a Iteração 7
- Introduzir assimetria orgânica de desgaste: chaminé erodida com topo quebrado em degraus nas Casas B e C, ripas/vigas partidas inclinadas saindo dos buracos de telhado, tábuas de barricada diagonais em janelas selecionadas e placas de ardósia soltas/deslocadas.

## Iteração 7/10 — Desgaste Orgânico, Chaminés Erodidas e Barricadas

### Alterações realizadas
- Criado helper `add_eroded_chimney()` com base em `stone_dark`, fuste em `stone_mid`, duto interno escurecido (`wood_charred`) e coroamento assimétrico em degraus rotacionados, aplicado à Casa B (emergindo da água traseira) e à Casa C (empena `-X`).
- Adicionadas tábuas de barricada diagonais em janelas selecionadas das Casas A, B e C, ripas/caibros partidos projetando-se dos vãos de colapso, telhas de ardósia escorregadas sobre a água e caídas no solo, e leve desalinhamento nos pilares e degrau do alpendre da Casa A.
- Na Casa C, a cumeeira e as vigas internas foram inclinadas e parcialmente rompidas, com uma viga caída apoiada no interior da ruína.

### Contagem de triângulos e métricas (`iter_07`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1888 | 3.60 × 3.26 × 2.89 | -0.0661 | +0.1517 | 0.1113 | PASS / PASS |
| `outskirts_house_ruin_b` | 1844 | 3.02 × 3.10 × 3.31 | -0.0719 | +0.1497 | 0.1216 | PASS / PASS |
| `outskirts_house_ruin_c` | 1336 | 3.37 × 2.58 × 2.33 | -0.0665 | +0.1204 | 0.1120 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** A chaminé erodida da Casa B enriqueceu muito a silhueta superior, e as barricadas/telhas soltas/vigas caídas quebraram a rigidez mecânica, aproximando o desgaste da estética sombria da referência.
- **O que ainda diverge:** Na leitura isométrica, o contraste entre o embasamento térreo de pedra (`stone_mid`) e o reboco do andar superior (`plaster_aged`) ainda é sutil demais, e as fiadas de ardósia têm tom muito uniforme. Além disso, faltam cachorros/mísulas de madeira sustentando o balanço do segundo pavimento (jetty) nas Casas A e B.

### Ação planejada para a Iteração 8
- Calibrar o contraste isométrico de materiais: alternar fiadas selecionadas de ardósia com `stone_dark` para variação tonal sutil no telhado, escurecer o corpo do embasamento de pedra (`stone_dark`) com relevos em `stone_mid` para destacar o andar superior em `plaster_aged`, adicionar mísulas de madeira sob o balanço das Casas A e B e enriquecer o contraste da empena intacta da Casa C.

## Iteração 8/10 — Contraste Isométrico de Materiais e Mísulas de Balanço

### Alterações realizadas
- Escurecido o embasamento térreo (`A_StoneBase`, `B_StoneBase`, `C_StoneIntact`) para `stone_dark` com relevos de alvenaria em `stone_mid`, criando separação visual imediata entre a base de pedra e o andar superior em `plaster_aged`.
- Adicionadas mísulas/cachorros de madeira (`wood_dark`) sob a cinta de balanço (jetty) nas fachadas `-Y` e `+X` das Casas A e B, reforçando a linha de sombra entre pavimentos na câmera isométrica.
- Na Casa C, convertida a empena intacta para `plaster_aged` emoldurada por viga de amarração e pendural em `wood_dark`, além de relevos extras em `stone_mid` nas paredes externas.
- Testada alternância de fiadas de ardósia com `Mat_Outskirts_StoneDark` a cada 3 fiadas em `make_roof_with_hole()`.

### Contagem de triângulos e métricas (`iter_08`)
| Asset | Triângulos | Dimensões (X × Y × Z) | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1972 | 3.60 × 3.26 × 2.89 | -0.0668 | +0.1513 | 0.1125 | PASS / PASS |
| `outskirts_house_ruin_b` | 1916 | 3.02 × 3.10 × 3.31 | -0.0721 | +0.1486 | 0.1220 | PASS / PASS |
| `outskirts_house_ruin_c` | 1384 | 3.37 × 2.58 × 2.33 | -0.0668 | +0.1199 | 0.1126 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** A leitura de materiais no ângulo isométrico ficou muito mais nítida — a base escura de pedra com cunhais alternados e as mísulas sob o segundo pavimento fazem o enxaimel com reboco saltar exatamente como nos dois sobrados de `crop_houses.png`. A empena clara com madeiramento na Casa C criou ótimo ponto focal junto à ruína aberta.
- **O que ainda diverge:** A alternância de fiada inteira no telhado criou faixas horizontais um pouco regulares demais na água da Casa A (em `crop_houses.png`, a variação de telhas é localizada e irregular, não listrada). Além disso, falta consolidar a otimização de malha (remoção de vértices duplicados/faces degeneradas) e a validação obrigatória por `assert` de orçamento de triângulos, pivô XY e base em `Z = 0` em toda execução.

### Ação planejada para a Iteração 9
- Remover o padrão listrado de fiadas inteiras nos telhados e substituí-lo por telhas pontuais deslocadas/desgastadas (`stone_dark` / `stone_moss`) junto aos beirais e buracos.
- Adicionar rotina de limpeza/otimização de malha (`optimize_mesh()`) e validações estritas por `assert` (orçamento `<= 2500` triângulos, `min_z == 0.0`, pivô centralizado em XY) executadas incondicionalmente em `main()`.

## Iteração 9/10 — Otimização de Malha, Manchas Pontuais de Ardósia e Validação Estrita

### Alterações realizadas
- Removida a alternância listrada de fiadas inteiras nos telhados em `make_roof_with_hole()` e substituída por manchas pontuais de ardósia musgosa (`stone_moss`) e escurecida (`stone_dark`) junto aos beirais e ao redor dos buracos de colapso.
- Adicionada função `optimize_and_validate_asset()` executada incondicionalmente para as 3 casas: solda vértices duplicados (`remove_doubles` a `0.0005`), recalcula normais externas e valida via `assert` o orçamento de triângulos (`<= 2500`), base em `Z = 0` (`abs(min_z) < 1e-3`) e centralização em XY (`abs(cx), abs(cy) < 1e-2`).

### Contagem de triângulos e métricas (`iter_09`)
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` / XY | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | --- | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 1996 | 3.60 × 3.26 × 2.89 | 0.0 / (0, 0) | -0.0663 | +0.1515 | 0.1117 | PASS / PASS |
| `outskirts_house_ruin_b` | 1936 | 3.02 × 3.10 × 3.31 | 0.0 / (0, 0) | -0.0721 | +0.1501 | 0.1222 | PASS / PASS |
| `outskirts_house_ruin_c` | 1392 | 3.37 × 2.58 × 2.33 | 0.0 / (0, 0) | -0.0664 | +0.1198 | 0.1121 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** A remoção das faixas horizontais uniformes nos telhados deixou a ardósia muito mais natural e coerente com a referência, enquanto as manchas pontuais de musgo e desgaste quebram a monotonia sem criar padrão artificial. Todas as 3 casas passam nas validações rígidas de orçamento, pivô e assentamento no solo com boa folga abaixo de 2500 triângulos.
- **O que ainda diverge:** Pequenos acentos finais de acabamento podem enriquecer ainda mais a leitura de silhueta e narrativa: um suporte de ferro forjado (`iron_dark`) junto ao alpendre e uma viga caída na base da Casa A, uma pequena janela/respiro de sótão na empena triangular da Casa B e lascas de ardósia caídas dentro da ruína aberta da Casa C.

### Ação planejada para a Iteração 10
- Aplicar os acentos finais de acabamento (`iron_dark`, respiro de sótão na empena da Casa B, destroços de ardósia no interior da Casa C), executar `--iter 10 --export` para gerar os arquivos finais `.glb` e `.blend`, inspecionar visualmente `*_iter_10_compare.png` e consolidar o resumo comparativo `iter_01` → `iter_10`.

## Iteração 10/10 — Polimento Final, Acentos de Acabamento e Exportação GLB/BLEND

### Alterações realizadas
- Casa A: adicionado suporte/gancho de lanterna em ferro forjado (`iron_dark`) na entrada do alpendre e viga carbonizada caída (`wood_charred`) junto ao entulho frontal em `-Y`.
- Casa B: adicionada pequena janela/respiro de sótão recuada no triângulo da empena frontal `-Y` e ferragens/dobradiças de ferro (`iron_dark`) na porta térrea.
- Casa C: adicionadas lascas de ardósia caídas (`roof_slate`) sobre o piso interno da metade colapsada e ponta de viga carbonizada projetando-se da parede leste quebrada.
- Executado `--iter 10 --export` gerando os 3 arquivos finais `.glb` em `apps/web/public/models/outskirts/` e os 3 `.blend` editáveis em `tools/blender-outskirts/blend/`, com todas as validações por `assert` aprovadas (`tris <= 2500`, `min_z == 0.0`, pivô centralizado em XY e `palette_status == PASS` em isométrica e 3/4).

### Contagem de triângulos e métricas (`iter_10` — Final)
| Asset | Triângulos | Limite | Dimensões (X × Y × Z) | `min_z` / XY | Iso `luma_delta` | Iso `sat_delta` | Iso `rgb_dist` | Status Iso / 3-4 |
| --- | ---: | ---: | --- | --- | ---: | ---: | ---: | --- |
| `outskirts_house_ruin_a` | 2028 | 2500 | 3.60 × 3.26 × 2.89 | 0.0 / (0, 0) | -0.0663 | +0.1515 | 0.1118 | PASS / PASS |
| `outskirts_house_ruin_b` | 2020 | 2500 | 3.02 × 3.10 × 3.31 | 0.0 / (0, 0) | -0.0722 | +0.1503 | 0.1222 | PASS / PASS |
| `outskirts_house_ruin_c` | 1428 | 2500 | 3.37 × 2.58 × 2.33 | 0.0 / (0, 0) | -0.0664 | +0.1196 | 0.1121 | PASS / PASS |

### Análise visual vs. `crop_houses.png`
- **O que melhorou:** O respiro de sótão na empena da Casa B, os detalhes de ferro forjado na entrada das Casas A e B e os destroços de ardósia dentro da Casa C fecharam o conjunto com excelente leitura de silhueta e escala tanto na visão isométrica do jogo quanto no close 3/4. Os 3 assets compartilham rigorosamente a paleta dark-medieval da referência (`PASS` em todas as métricas de cor/luminância/saturação).
- **Resultado final:** Prontos para integração na cena `outskirts` sem ultrapassar o orçamento de 2500 triângulos por casa.

## Resumo Consolidado da Evolução (`iter_01` → `iter_10`)

| Iteração | Foco Principal | Tris A | Tris B | Tris C | Status Paleta (Iso / 3-4) |
| --- | --- | ---: | ---: | ---: | --- |
| `iter_01` | Blocagem estrutural, proporções, pivô XY e base `Z = 0` | 228 | 184 | 184 | PASS / PASS |
| `iter_02` | Estrutura de enxaimel (`wood_dark`), plinto/jetty e telhado deslocado na Casa C | 740 | 696 | 332 | PASS / PASS |
| `iter_03` | Buracos de colapso nos telhados, caibros/ripas expostos e ruína oca na Casa C | 816 | 772 | 700 | PASS / PASS |
| `iter_04` | Fiadas escalonadas de ardósia, bordas dentadas, cumeeira irregular e pináculos | 1092 | 1024 | 916 | PASS / PASS |
| `iter_05` | Janelas recuadas com caixilhos/peitoris, portas e alpendre medieval aberto na Casa A | 1588 | 1456 | 1036 | PASS / PASS |
| `iter_06` | Cunhais de pedra alternados (selando quina da Casa C), relevos e entulho com musgo | 1828 | 1672 | 1264 | PASS / PASS |
| `iter_07` | Desgaste orgânico: chaminés erodidas (B e C), barricadas, telhas e vigas partidas | 1888 | 1844 | 1336 | PASS / PASS |
| `iter_08` | Contraste isométrico (`stone_dark` vs `plaster_aged`), mísulas de balanço e empena na Casa C | 1972 | 1916 | 1384 | PASS / PASS |
| `iter_09` | Remoção de listras no telhado (manchas pontuais), solda de vértices e `assert` estritos | 1996 | 1936 | 1392 | PASS / PASS |
| `iter_10` | Acentos finais (`iron_dark`, respiro de sótão, detritos de ardósia) e exportação `.glb`/`.blend` | 2028 | 2020 | 1428 | PASS / PASS |
