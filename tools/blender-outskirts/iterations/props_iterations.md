# Log de Iterações Visuais — Outskirts Props & Torches (TASK_OUTSKIRTS_03)

- **Branch:** `feat/outskirts-03-props`
- **Referência principal:** `references/outskirts/crop_props_trees.png` (e `references/outskirts/target_reference.jpeg` / `crop_houses.png`)
- **Orçamento de triângulos:** `<= 1200` triângulos por asset (`OUTSKIRTS_MAX_TRIS["prop"]`)
- **Escala:** `1 tile = 5.0 × 5.0`, base em `Z = 0` no Blender (`Y = 0` no glTF), centralizados em XY.

---

## Iteração 1/10 — Blocagem estrutural nas proporções exatas

### Alterações
- Criação de `tools/blender-outskirts/build_props.py` importando `style_kit.py` (`build_shared_materials`, `finalize_and_ground`, `export_glb`, `save_blend`, `render_and_compare`, `triangle_count`).
- Blocagem inicial dos 5 props (`outskirts_tree_dead_a`, `outskirts_tree_dead_b`, `outskirts_torch`, `outskirts_brazier`, `outskirts_grave_fence`) nas dimensões alvo com base assentada em `Z = 0`.
- Configurado fallback de renderização para Cycles CPU em runtime (preservando luzes, chão, world e câmeras do `style_kit.py`) devido à ausência de Metal GPU no subprocesso headless.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 148 | `1.453 × 1.568 × 3.209` | `0.0` | PASS | `-0.0557` | `0.0934` | PASS |
| `outskirts_tree_dead_b` | 76 | `1.754 × 1.103 × 2.295` | `0.0` | PASS | `-0.0539` | `0.0902` | PASS |
| `outskirts_torch` | 88 | `0.380 × 0.380 × 1.460` | `0.0` | PASS | `-0.0475` | `0.0789` | PASS |
| `outskirts_brazier` | 124 | `0.704 × 0.680 × 1.063` | `0.0` | PASS | `-0.0351` | `0.0592` | PASS |
| `outskirts_grave_fence` | 180 | `2.080 × 0.857 × 1.101` | `0.0` | PASS | `-0.0532` | `0.0892` | PASS |

### Crítica visual honesta
- **`tree_dead_a`**: tronco é um cone reto rígido com galhos desconectados no topo; zero organicidade frente às silhuetas sinuosas da referência.
- **`tree_dead_b`**: galhos secundários ficaram flutuando sem encaixar no tronco inclinado; pedra de base é um cubo sem modelagem.
- **`torch`**: porte geral coerente com a referência, mas base é um bloco liso, haste sem anéis e topo é um cone sólido em vez de cesta de ferro vazada.
- **`brazier`**: silhueta de tripé reconhecível, mas pernas são retas, tigela é sólida e a brasa forma um disco plano artificial sem carvão escuro.
- **`grave_fence`**: grade e postes excessivamente retos e simétricos; lápides sem chanfro nem erosão.

### Próximo ajuste (Iteração 2)
- Criar gerador procedural de tubos orgânicos multi-segmento em `bmesh` (com curvatura, torção e afilamento contínuo) e reconstruir os troncos e raízes salientes enraizadas de `tree_dead_a` e `tree_dead_b`, eliminando totalmente cilindros retos e desconexões.

---

## Iteração 2/10 — Troncos orgânicos curvados e raízes salientes (`tree_dead_a` e `tree_dead_b`)

### Alterações
- Implementada a função `make_organic_tube()` via `bmesh` gerando malhas contínuas curvadas, torcidas (`twist_rad`) e com afilamento orgânico.
- Reconstruída `outskirts_tree_dead_a` com tronco em S retorcido, 5 raízes salientes enraizadas em `Z = 0` e 3 galhos primários ancorados internamente no tronco.
- Reconstruída `outskirts_tree_dead_b` com tronco fortemente inclinado, 4 raízes expostas de sustentação, 3 galhos primários conectados (corrigindo a desconexão da Iteração 1) e uma rocha musgosa (`make_rock_cluster`, `stone_moss`) encaixada junto às raízes.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 386 | `1.756 × 1.371 × 3.092` | `0.0` | PASS | `-0.0553` | `0.0927` | PASS |
| `outskirts_tree_dead_b` | 332 | `2.072 × 1.423 × 2.249` | `0.0` | PASS | `-0.0543` | `0.0909` | PASS |
| `outskirts_torch` | 88 | `0.380 × 0.380 × 1.460` | `0.0` | PASS | `-0.0475` | `0.0789` | PASS |
| `outskirts_brazier` | 124 | `0.704 × 0.680 × 1.063` | `0.0` | PASS | `-0.0351` | `0.0592` | PASS |
| `outskirts_grave_fence` | 180 | `2.080 × 0.857 × 1.101` | `0.0` | PASS | `-0.0532` | `0.0892` | PASS |

### Crítica visual honesta
- **`tree_dead_a`**: grande salto de organicidade no tronco e nas raízes; porém a copa ainda tem apenas 3 hastes longas sem bifurcações, faltando a silhueta densa de galhos quebrados vista em `crop_props_trees.png` e `crop_houses.png`.
- **`tree_dead_b`**: inclinação e raízes expostas convincentes e todas as conexões fechadas; galhos primários ainda estão retos demais e sem ramificação secundária/terciária.
- **`torch`, `brazier`, `grave_fence`**: ainda na blocagem da Iteração 1 (serão detalhados nas Iterações 4, 5 e 6).

### Próximo ajuste (Iteração 3)
- Adicionar 2º e 3º níveis de ramificação (galhos secundários e pontas terciárias retorcidas afinando progressivamente) em `tree_dead_a` e `tree_dead_b`, usando seções de 4 lados nos ramos finos para preservar o orçamento de `<= 1200` triângulos.

---

## Iteração 3/10 — Ramificação secundária e terciária afinando nas pontas (`tree_dead_a` e `tree_dead_b`)

### Alterações
- Adicionados 4 galhos primários, 9 bifurcações secundárias e 8 pontas terciárias retorcidas em `outskirts_tree_dead_a`, com afilamento progressivo até `r = 0.008–0.010` e seções de 4 lados nos ramos finos.
- Adicionados 4 galhos primários assimétricos, 7 bifurcações secundárias e 5 pontas terciárias em `outskirts_tree_dead_b`, acompanhando a inclinação dramática do tronco.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 666 | `1.820 × 1.854 × 3.222` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 514 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0914` | PASS |
| `outskirts_torch` | 88 | `0.380 × 0.380 × 1.460` | `0.0` | PASS | `-0.0475` | `0.0789` | PASS |
| `outskirts_brazier` | 124 | `0.704 × 0.680 × 1.063` | `0.0` | PASS | `-0.0351` | `0.0592` | PASS |
| `outskirts_grave_fence` | 180 | `2.080 × 0.857 × 1.101` | `0.0` | PASS | `-0.0532` | `0.0892` | PASS |

### Crítica visual honesta
- **`tree_dead_a`**: silhueta da copa e sombras projetadas já se aproximam muito das árvores mortas da referência (`crop_props_trees.png` e `crop_houses.png`), mantendo apenas 666 triângulos; algumas pontas terciárias (`r=0.008`) ficaram ligeiramente finas demais na vista isométrica (serão ajustadas na Iteração 8).
- **`tree_dead_b`**: excelente assimetria inclinada e raízes expostas; silhueta bem distinta da árvore A, com apenas 514 triângulos.
- **`torch`**: ainda no estado de blocagem simples.

### Próximo ajuste (Iteração 4)
- Modelar `outskirts_torch` em detalhe: pedestal escalonado de pedra com `apply_bevel`, haste com anéis de ferro forjado, mãos-francesas sob a coroa, cesta vazada com barras inclinadas, cama de carvão (`wood_charred`) e chama/brasas esculpidas (`ember`).

---

## Iteração 4/10 — Pedestal, anéis forjados e cesta vazada em `outskirts_torch`

### Alterações
- Implementada `make_iron_ring()` para aros de ferro vazados com baixo custo poligonal.
- Reconstruída `outskirts_torch`: pedestal escalonado em 2 níveis (`stone_dark` + `stone_mid`) com `apply_bevel`, colar de ferro na base, haste de madeira escura com 3 anéis de ferro forjado, cesta superior vazada (2 aros + 6 barras curvas em `make_organic_tube`), leito de carvão (`wood_charred`) e chama/brasas em 3 línguas esculpidas (`ember`).

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 666 | `1.820 × 1.854 × 3.222` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 514 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0914` | PASS |
| `outskirts_torch` | 782 | `0.390 × 0.390 × 1.481` | `0.0` | PASS | `-0.0440` | `0.0730` | PASS |
| `outskirts_brazier` | 124 | `0.704 × 0.680 × 1.063` | `0.0` | PASS | `-0.0351` | `0.0592` | PASS |
| `outskirts_grave_fence` | 180 | `2.080 × 0.857 × 1.101` | `0.0` | PASS | `-0.0532` | `0.0892` | PASS |

### Crítica visual honesta
- **`torch`**: grande evolução visual — a cesta vazada deixa o brilho da chama vazar pelas grades tanto em 3/4 quanto na câmera isométrica, remetendo diretamente à tocha em frente à casa em `crop_props_trees.png`. A `rgb_dist` caiu de `0.0789` para `0.0730`. Falta apenas um toque sutil de desgaste/musgo no pedestal (Iteração 7).
- **`brazier`**: ainda é um cone fechado simples com tampa brilhante plana.

### Próximo ajuste (Iteração 5)
- Modelar `outskirts_brazier` com tripé curvado de ferro forjado com pés em garra, anel estrutural intermediário, tigela vazada com 8 barras curvas, cama irregular de carvão escuro (`wood_charred`) e brasas emissivas (`ember`) emergindo entre o carvão.

---

## Iteração 5/10 — Tripé curvado, tigela vazada, carvão e brasas em `outskirts_brazier`

### Alterações
- Reconstruído `outskirts_brazier` com 3 pernas curvas de ferro forjado (`make_organic_tube`) abraçando o bojo até o aro superior, anel estrutural intermediário (`MidBraceRing`), prato de cinzas (`AshPan`), cesta vazada com 3 aros e 8 barras verticais curvas, 6 blocos irregulares de carvão escuro (`wood_charred`), 4 núcleos de brasas (`ember`) e língua de chama central.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 666 | `1.820 × 1.854 × 3.222` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 514 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0914` | PASS |
| `outskirts_torch` | 782 | `0.390 × 0.390 × 1.481` | `0.0` | PASS | `-0.0440` | `0.0730` | PASS |
| `outskirts_brazier` | 898 | `0.747 × 0.747 × 1.069` | `0.0` | PASS | `-0.0436` | `0.0732` | PASS |
| `outskirts_grave_fence` | 180 | `2.080 × 0.857 × 1.101` | `0.0` | PASS | `-0.0532` | `0.0892` | PASS |

### Crítica visual honesta
- **`brazier`**: silhueta medieval autêntica — a cesta vazada cria uma sombra rendada convincente, o carvão escuro emoldura as brasas incandescentes e o tripé curvado tem peso visual bem equilibrado em 898 triângulos (`0.747 × 0.747 × 1.069`).
- **`grave_fence`**: último prop ainda em blocagem rígida e simétrica.

### Próximo ajuste (Iteração 6)
- Reconstruir `outskirts_grave_fence` com postes irregulares de pedra chanfrada e estaca central de madeira torta, travessas empenadas, barras de ferro forjado com pontas de lança (algumas tortas e quebradas) e 2 lápides erodidas inclinadas com `apply_bevel`.

---

## Iteração 6/10 — Postes irregulares, barras tortas/quebradas e lápides erodidas em `outskirts_grave_fence`

### Alterações
- Implementada `make_tombstone_arched()` com perfil arqueado irregular, canto lascado e `apply_bevel`.
- Reconstruída `outskirts_grave_fence`: 2 pilares de pedra chanfrados e inclinados com capitéis assimétricos (`stone_mid` / `stone_dark`), 1 estaca central orgânica de madeira torta (`wood_dark`), 4 travessas empenadas em 2 vãos desnivelados, 10 barras verticais de ferro forjado com pontas de lança (2 quebradas pela metade), lápide arqueada inclinada à frente-esquerda e cruz medieval chanfrada inclinada atrás-direita.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 666 | `1.820 × 1.854 × 3.222` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 514 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0914` | PASS |
| `outskirts_torch` | 782 | `0.390 × 0.390 × 1.481` | `0.0` | PASS | `-0.0440` | `0.0730` | PASS |
| `outskirts_brazier` | 898 | `0.747 × 0.747 × 1.069` | `0.0` | PASS | `-0.0436` | `0.0732` | PASS |
| `outskirts_grave_fence` | 600 | `2.206 × 0.899 × 1.193` | `0.0` | PASS | `-0.0546` | `0.0916` | PASS |

### Crítica visual honesta
- **`grave_fence`**: salto expressivo de caráter — a quebra de simetria nas barras quebradas, na estaca de madeira e nos capitéis dá leitura imediata de cemitério abandonado (600 triângulos). A cruz de pedra atrás da grade fica levemente próxima das barras na câmera isométrica e as bases dos postes/lápides ainda parecem muito limpas sobre o piso.
- **Conjunto geral**: todos os 5 props já têm silhueta definida, mas falta integração orgânica com o solo musgoso dos arredores (`stone_moss`) e maior contraste entre `wood_charred` e `ember`.

### Próximo ajuste (Iteração 7)
- Aplicar variação de materiais nas bases e detalhes: adicionar pedras musgosas (`stone_moss`) entre raízes das árvores, no pedestal da tocha e na base dos postes/lápides; reforçar `wood_charred` no combustível da tocha/braseiro e aumentar a visibilidade lateral das brasas `ember` no braseiro.

---

## Iteração 7/10 — Variação de materiais (`stone_moss`, `wood_charred` e contraste de `ember`)

### Alterações
- **`tree_dead_a`**: adicionadas 2 pedras musgosas (`stone_moss`) entre as raízes e 1 toco quebrado carbonizado (`wood_charred`).
- **`tree_dead_b`**: adicionadas segunda rocha musgosa (`stone_moss`) e laje escura (`stone_dark`) ancorando a base inclinada.
- **`torch`**: adicionadas 2 pedras musgosas abraçando os cantos do pedestal e 2 lascas de carvão (`wood_charred`) emoldurando a base da chama.
- **`brazier`**: ampliado o núcleo de brasas (`ember`) para vazar luz quente também pelas frestas laterais entre os aros de ferro.
- **`grave_fence`**: adicionadas 4 pedras musgosas (`stone_moss`) nas bases dos pilares e lápides e levemente reposicionada a cruz traseira.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 720 | `1.820 × 1.854 × 3.222` | `0.0` | PASS | `-0.0557` | `0.0934` | PASS |
| `outskirts_tree_dead_b` | 554 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0545` | `0.0914` | PASS |
| `outskirts_torch` | 862 | `0.431 × 0.409 × 1.481` | `0.0` | PASS | `-0.0442` | `0.0734` | PASS |
| `outskirts_brazier` | 898 | `0.747 × 0.747 × 1.069` | `0.0` | PASS | `-0.0415` | `0.0698` | PASS |
| `outskirts_grave_fence` | 680 | `2.206 × 0.920 × 1.193` | `0.0` | PASS | `-0.0545` | `0.0915` | PASS |

### Crítica visual honesta
- **`brazier`**: excelente ganho de contraste entre `wood_charred` e `ember` (`iso_rgb_dist` melhorou de `0.0732` para `0.0698`).
- **`tree_dead_a` e `tree_dead_b`**: as pedras musgosas dão ótima transição de solo, porém as pontas terciárias (`r = 0.008`) ainda ficam finas demais na câmera isométrica (`render_preview_iso`).
- **`torch`**: as pedras musgosas ampliaram o footprint X para `0.431` (alvo `~0.40`).
- **`grave_fence`**: as barras verticais de `0.026` ficam muito delgadas na vista isométrica e a cruz traseira ganha se ficar ligeiramente mais alta.

### Próximo ajuste (Iteração 8)
- Calibrar silhuetas para legibilidade máxima na câmera isométrica: engrossar levemente pontas terciárias das árvores (`r >= 0.012`), ajustar footprint da tocha para `~0.40`, reforçar foco luminoso do braseiro com línguas laterais de brasa e engrossar barras de ferro (`0.030`) + elevar a cruz em `grave_fence`.

---

## Iteração 8/10 — Legibilidade de silhuetas na câmera isométrica (`render_preview_iso`)

### Alterações
- **`tree_dead_a` e `tree_dead_b`**: calibrados os raios dos galhos terciários (`0.022–0.028` na base → `0.012` nas pontas) e adicionado 1 galho inferior adicional em `tree_dead_b` para silhueta mais expressiva.
- **`torch`**: compactadas as pedras musgosas do pedestal para dentro do footprint alvo (`0.390 × 0.390 × 1.481`).
- **`brazier`**: adicionadas 2 línguas laterais de brasa (`EmberFlameSubA` / `EmberFlameSubB`) ampliando o foco quente na vista de topo isométrica.
- **`grave_fence`**: engrossadas as barras de ferro (`0.026 → 0.030`) e pontas de lança (`0.030`) e elevada a cruz traseira (`+0.04m` em Z) para recorte nítido sobre a grade.

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 720 | `1.822 × 1.866 × 3.226` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 568 | `2.109 × 1.638 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0914` | PASS |
| `outskirts_torch` | 862 | `0.390 × 0.390 × 1.481` | `0.0` | PASS | `-0.0442` | `0.0734` | PASS |
| `outskirts_brazier` | 942 | `0.747 × 0.747 × 1.082` | `0.0` | PASS | `-0.0415` | `0.0698` | PASS |
| `outskirts_grave_fence` | 680 | `2.206 × 0.923 × 1.198` | `0.0` | PASS | `-0.0548` | `0.0919` | PASS |

### Crítica visual honesta
- **`tree_dead_a` e `tree_dead_b`**: todas as pontas terciárias agora são perfeitamente legíveis no painel isométrico sem pesar na silhueta. `tree_dead_b` tem `Y = 1.638` (alvo `~1.8`).
- **`torch`**: proporções e leitura de chama + gaiola vazada excelentes.
- **`brazier`**: as 3 línguas de fogo melhoraram ainda mais o foco luminoso (`r34_rgb_dist` caiu para `0.0792`, `iso_rgb_dist = 0.0698`).
- **`grave_fence`**: barras e cruz traseira muito mais legíveis na vista isométrica; largura X (`2.206`) e profundidade Y (`0.923`) estão ligeiramente acima do alvo `~2.1 × 0.85 × 1.15`.

### Próximo ajuste (Iteração 9)
- Ajuste fino de proporções exatas (`tree_dead_b` Y → `~1.78`, `grave_fence` → `~2.10 × 0.86 × 1.15`), limpeza de vértices duplicados e validação estrita com `assert triangle_count(asset) <= 1200` e `assert abs(min_z) <= 1e-3` para todos os 5 assets.

---

## Iteração 9/10 — Ajuste fino de proporções, limpeza de malha e validação estrita

### Alterações
- **`tree_dead_b`**: expandida levemente a abertura em Y dos galhos primários (`1.638 → 1.662`) para aproximar a silhueta assimétrica do alvo `~2.1 × 1.8 × 2.3`.
- **`grave_fence`**: ajustado espaçamento dos pilares e profundidade das lápides/pedras musgosas, trazendo o envelope para `2.090 × 0.851 × 1.178` (aderência quase exata ao alvo `~2.1 × 0.85 × 1.15`).
- **Higiene de malha e asserções**: adicionada limpeza de vértices duplicados via `bmesh.ops.remove_doubles(dist=1e-4)` antes da exportação e asserções obrigatórias de runtime (`assert tris <= OUTSKIRTS_MAX_TRIS["prop"]` e `assert abs(min_z) <= 1e-3`).

### Métricas e Triângulos
| Asset | Triângulos | Dimensões (X × Y × Z) | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 720 | `1.822 × 1.866 × 3.226` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 568 | `2.109 × 1.662 × 2.345` | `0.0` | PASS | `-0.0546` | `0.0915` | PASS |
| `outskirts_torch` | 862 | `0.390 × 0.390 × 1.481` | `0.0` | PASS | `-0.0442` | `0.0734` | PASS |
| `outskirts_brazier` | 942 | `0.747 × 0.747 × 1.082` | `0.0` | PASS | `-0.0415` | `0.0698` | PASS |
| `outskirts_grave_fence` | 676 | `2.090 × 0.851 × 1.178` | `0.0` | PASS | `-0.0547` | `0.0919` | PASS |

### Crítica visual honesta
- **`grave_fence`**: encaixe dimensional praticamente perfeito (`2.090 × 0.851 × 1.178`), com redução de 4 triângulos redundantes (`680 → 676`) e excelente legibilidade isométrica das barras, estaca central e cruz.
- **`tree_dead_b`**: ainda pode ganhar ~0.10m em abertura Y (`1.662 → ~1.77`) para fechar ainda mais no alvo `~2.1 × 1.8 × 2.3`.
- **Validação final**: falta elevar a amostragem de preview para a inspeção final da Iteração 10 e incluir asserções estritas de `palette_status == "PASS"` (iso e 3/4) e integridade dos `.glb` exportados.

### Próximo ajuste (Iteração 10)
- Polimento final de abertura Y em `tree_dead_b`, aumento da qualidade de renderização de preview (`24` samples Cycles CPU), asserções estritas de `palette_status == "PASS"` em ambas as câmeras e inspeção visual final dos 5 comparativos `*_iter_10_compare.png`.

---

## Iteração 10/10 — Polimento final, renderização de alta nitidez e aprovação integral

### Alterações
- **`tree_dead_b`**: ajuste fino na abertura Y dos galhos primários (`1.662 → 1.802`), atingindo `2.109 × 1.802 × 2.345` contra o alvo `~2.1 × 1.8 × 2.3`.
- **Renderização e validação final**: elevada a amostragem de preview Cycles CPU para `24` samples e adicionadas asserções estritas de `palette_status == "PASS"` (iso e 3/4) e integridade dos arquivos `.glb` exportados (`exists` e `size > 0`).
- **Inspeção visual completa**: os 5 comparativos `*_iter_10_compare.png` foram inspecionados visualmente contra `references/outskirts/crop_props_trees.png` sem defeitos de geometria, sem peças flutuando e com sombras/paleta coerentes com o cenário noturno medieval.

### Métricas e Triângulos Finais
| Asset | Triângulos | Limite | Dimensões (X × Y × Z) | Alvo | `min_z` | Iso `palette_status` | Iso `luma_delta` | Iso `rgb_dist` | 3/4 `palette_status` |
|---|---:|---:|---|---|---:|---|---:|---:|---|
| `outskirts_tree_dead_a` | 720 | 1200 | `1.822 × 1.866 × 3.226` | `~1.9 × 1.9 × 3.2` | `0.0` | PASS | `-0.0557` | `0.0935` | PASS |
| `outskirts_tree_dead_b` | 568 | 1200 | `2.109 × 1.802 × 2.345` | `~2.1 × 1.8 × 2.3` | `0.0` | PASS | `-0.0546` | `0.0915` | PASS |
| `outskirts_torch` | 862 | 1200 | `0.390 × 0.390 × 1.481` | `~0.40 × 0.40 × 1.45` | `0.0` | PASS | `-0.0442` | `0.0733` | PASS |
| `outskirts_brazier` | 942 | 1200 | `0.747 × 0.747 × 1.082` | `~0.75 × 0.75 × 1.05` | `0.0` | PASS | `-0.0415` | `0.0698` | PASS |
| `outskirts_grave_fence` | 676 | 1200 | `2.090 × 0.851 × 1.178` | `~2.1 × 0.85 × 1.15` | `0.0` | PASS | `-0.0547` | `0.0919` | PASS |

### Veredito Visual Final
- **Árvores mortas (`tree_dead_a`, `tree_dead_b`)**: troncos retorcidos contínuos, raízes expostas enraizadas no chão com pedras musgosas (`stone_moss`) e 3 níveis de ramificação perfeitamente legíveis em câmera isométrica.
- **Fontes de luz (`torch`, `brazier`)**: cestas de ferro forjado vazadas com contraste nítido entre carvão escuro (`wood_charred`) e brasas/chamas emissivas (`ember`), projetando sombras rendadas e foco quente fiel à tocha da referência.
- **Cerca de cemitério (`grave_fence`)**: postes irregulares chanfrados, estaca central de madeira torta, grades tortas/quebradas e duas lápides erodidas inclinadas (arqueada + cruz medieval) com excelente leitura isométrica.
- **Pronto para entrega**: todos os 5 `.glb`, 5 `.blend`, previews `iter_01..10` e métricas passaram em 100% das verificações de orçamento (`<= 1200` tris), assentamento (`Z = 0`) e paleta (`PASS`).
