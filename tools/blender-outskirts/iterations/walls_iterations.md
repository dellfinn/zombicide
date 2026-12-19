# Log de Iterações Visuais — Outskirts 02: Muralhas Quebradas, Arcos, Pilar e Escombros

Referência visual oficial: `references/outskirts/crop_walls_arches.png` e `references/outskirts/target_reference.jpeg`.
Script gerador: `tools/blender-outskirts/build_walls.py` (importando `tools/blender-outskirts/style_kit.py`).
Orçamento máximo por modelo: `1500` triângulos (`OUTSKIRTS_MAX_TRIS["wall"]`).

## Iteração 1/10 — Blocagem de Dimensões e Proporções (`Z = 0`)

- **Alterações aplicadas:**
  - Criação do pipeline `build_walls.py` integrando `style_kit.py` (`build_shared_materials`, `apply_bevel`, `finalize_and_ground`, `export_glb`, `save_blend`, `render_and_compare`) com fallback em tempo de execução para Cycles CPU no ambiente headless sandboxed (mantendo `style_kit.py` intacto).
  - Blocagem inicial dos 4 ativos nas dimensões do contrato:
    - `outskirts_wall_broken`: `3.40 × 0.65 × 1.45` m
    - `outskirts_arch_ruin`: `3.10 × 0.75 × 2.35` m
    - `outskirts_pillar`: `0.80 × 0.80 × 1.90` m
    - `outskirts_rubble`: `1.90 × 1.50 × 0.656` m
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `132 tris` | `dL=-0.0521`, `dS=0.0666`, `rgb=0.0887` | `PASS`
  - `outskirts_arch_ruin`: `132 tris` | `dL=-0.0548`, `dS=0.1060`, `rgb=0.0937` | `PASS`
  - `outskirts_pillar`: `132 tris` | `dL=-0.0536`, `dS=0.1414`, `rgb=0.0919` | `PASS`
  - `outskirts_rubble`: `132 tris` | `dL=-0.0472`, `dS=0.0849`, `rgb=0.0805` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - Proporções gerais e escala batem bem com o contrato e a paleta escura dessaturada já casa com a referência (`PASS`), porém todas as 4 peças ainda são caixas primitivas lisas.
  - `outskirts_arch_ruin` parece um pórtico retangular simples, sem arco semicircular vazado nem aduelas radiais (voussoirs).
  - `outskirts_wall_broken` parece uma escada de 3 blocos sem fiadas de pedra nem quebra irregular.
  - `outskirts_pillar` é simétrico e liso demais; `outskirts_rubble` tem uma base retangular artificial.
- **Próximo ajuste (Iteração 2):**
  - Modelar o arco românico real em `outskirts_arch_ruin` com vão semicircular vazado, pilares em fiadas de pedra, imposta saliente e 9 aduelas radiais em cunha (`voussoirs`) com pedra-chave destacada.

## Iteração 2/10 — Arco Românico Real com Vão Vazado e Aduelas Radiais (`outskirts_arch_ruin`)

- **Alterações aplicadas:**
  - Adicionado helper `add_voussoir()` usando `bmesh` para gerar cunhas radiais chanfradas limpas no plano XZ.
  - Reconstruído `outskirts_arch_ruin` com dois pilares em 4 fiadas horizontais (incluindo imposta saliente), vão semicircular vazado (`R = 0.70` m, altura livre `1.88` m), 9 aduelas radiais (`voussoirs`) com juntas pronunciadas e pedra-chave (`keystone`) elevada/saliente, além de spandrels laterais.
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `132 tris` | `dL=-0.0521`, `dS=0.0666`, `rgb=0.0887` | `PASS`
  - `outskirts_arch_ruin`: `924 tris` | `dL=-0.0576`, `dS=0.1147`, `rgb=0.0986` | `PASS`
  - `outskirts_pillar`: `132 tris` | `dL=-0.0536`, `dS=0.1414`, `rgb=0.0919` | `PASS`
  - `outskirts_rubble`: `132 tris` | `dL=-0.0472`, `dS=0.0849`, `rgb=0.0805` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - Salto enorme em `outskirts_arch_ruin`: o vão semicircular e as 9 aduelas radiais já leem claramente como arco medieval românico tanto em 3/4 quanto na vista isométrica.
  - Ainda falta no topo do arco a silhueta quebrada em degraus assimétricos de blocos pesados sobre o extradorso (hoje os dois lados superiores estão quase simétricos).
  - `outskirts_wall_broken` ainda está em blocagem lisa de 3 caixas.
- **Próximo ajuste (Iteração 3):**
  - Construir `outskirts_wall_broken` em fiadas reais de blocos de pedra (running bond) com bordas e topo quebrados em degraus assimétricos, e adicionar blocos de coroamento escalonados irregulares no topo de `outskirts_arch_ruin`.

## Iteração 3/10 — Quebra Escalonada em Fiadas (`wall_broken`) e Topo em Degraus (`arch_ruin`)

- **Alterações aplicadas:**
  - `outskirts_wall_broken` reconstruído em 4 fiadas horizontais em amarração desencontrada (*running bond*) com 17 blocos individuais e silhueta de ruína descendente da esquerda para a direita.
  - `outskirts_arch_ruin` recebeu 7 blocos de spandrel e coroamento assimétricos sobre o extradorso das aduelas, criando o contorno quebrado em degraus característico do arco em `crop_walls_arches.png`.
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `748 tris` | `dL=-0.0521`, `dS=0.0647`, `rgb=0.0888` | `PASS`
  - `outskirts_arch_ruin`: `1056 tris` | `dL=-0.0580`, `dS=0.1128`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `132 tris` | `dL=-0.0536`, `dS=0.1415`, `rgb=0.0919` | `PASS`
  - `outskirts_rubble`: `132 tris` | `dL=-0.0472`, `dS=0.0851`, `rgb=0.0806` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - A silhueta escalonada do topo do arco e da muralha melhorou drasticamente e já conversa com a composição de `crop_walls_arches.png`.
  - Porém, os blocos da muralha e dos pilares do arco ainda estão alinhados de forma rígida no eixo Y e perfeitamente ortogonais, lembrando blocos empilhados novos em vez de alvenaria medieval assentada e erodida.
- **Próximo ajuste (Iteração 4):**
  - Introduzir relevo de blocos salientes e reentrantes (deslocamentos em Y, variação de espessura e micro-inclinações orgânicas) + cunhal lateral em `wall_broken` e variação de profundidade nas aduelas/spandrels de `arch_ruin`.

## Iteração 4/10 — Relevo de Blocos Salientes/Reentrantes e Desgaste Orgânico (`wall_broken` e `arch_ruin`)

- **Alterações aplicadas:**
  - Introduzidos deslocamentos alternados em Y (`±0.02` a `±0.035` m), variações de espessura de bloco e micro-inclinações (`0.5°` a `2.6°`) em todas as fiadas de `outskirts_wall_broken` e nos pilares, aduelas e coroamento de `outskirts_arch_ruin`.
  - Adicionado bloco de cunhal lateral (`Wall_Quoin_L`) à extremidade esquerda de `outskirts_wall_broken` para reforçar o peso estrutural medieval.
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `792 tris` | `dL=-0.0527`, `dS=0.0679`, `rgb=0.0898` | `PASS`
  - `outskirts_arch_ruin`: `1056 tris` | `dL=-0.0580`, `dS=0.1140`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `132 tris` | `dL=-0.0536`, `dS=0.1415`, `rgb=0.0919` | `PASS`
  - `outskirts_rubble`: `132 tris` | `dL=-0.0472`, `dS=0.0851`, `rgb=0.0806` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - As fachadas da muralha e do arco perderam o aspecto de caixa lisa: as juntas agora projetam sombras recortadas e a alternância de `stone_dark` e `stone_mid` destaca cada pedra na vista isométrica.
  - `outskirts_pillar` e `outskirts_rubble` continuam na blocagem da Iteração 1 e destoam fortemente do nível de detalhe já atingido em `wall_broken` e `arch_ruin`.
- **Próximo ajuste (Iteração 5):**
  - Modelar `outskirts_pillar` com plinto escalonado largo, contraforte lateral inclinado, fuste em fiadas alternadas e capitel lascado assimetricamente no topo.

## Iteração 5/10 — Plinto Escalonado, Contraforte e Capitel Lascado (`outskirts_pillar`)

- **Alterações aplicadas:**
  - `outskirts_pillar` reconstruído com plinto duplo escalonado (`0.82` m → `0.72` m), contraforte lateral inclinado em 2 níveis, fuste de 4 fiadas alternadas com micro-deslocamentos e rotações orgânicas, colarinho parcialmente quebrado e capitel assimétrico lascado no topo (`1.924` m).
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `792 tris` | `dL=-0.0527`, `dS=0.0679`, `rgb=0.0898` | `PASS`
  - `outskirts_arch_ruin`: `1056 tris` | `dL=-0.0580`, `dS=0.1140`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `572 tris` | `dL=-0.0536`, `dS=0.1371`, `rgb=0.0917` | `PASS`
  - `outskirts_rubble`: `132 tris` | `dL=-0.0472`, `dS=0.0851`, `rgb=0.0806` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - `outskirts_pillar` ganhou peso arquitetônico medieval real e leitura excelente no topo quebrado em ambas as câmeras.
  - Ponto a melhorar depois: o contraforte lateral em `-X` fica parcialmente oculto pela massa do pilar na câmera isométrica (`+X, -Y`); vale reposicioná-lo para uma face visível na Iteração 8.
  - `outskirts_rubble` ainda é uma base retangular artificial.
- **Próximo ajuste (Iteração 6):**
  - Criar `add_chipped_stone()` com perturbação angular determinística de vértices e reconstruir `outskirts_rubble` como um monte orgânico de 17 blocos/lascas de pedra + 3 vigas quebradas (`wood_charred` / `wood_dark`).

## Iteração 6/10 — Pedras Angulosas e Vigas Carbonizadas em `outskirts_rubble`

- **Alterações aplicadas:**
  - Adicionado helper `add_chipped_stone()` com perturbação determinística de vértices em `bmesh` + `apply_bevel()` para simular lascas e blocos angulosos de alvenaria desabada.
  - Eliminada a caixa-base retangular de `outskirts_rubble`, substituída por 17 blocos/fragmentos angulosos empilhados organicamente + 3 vigas/tábuas partidas (`wood_charred` e `wood_dark`).
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `792 tris` | `dL=-0.0527`, `dS=0.0679`, `rgb=0.0898` | `PASS`
  - `outskirts_arch_ruin`: `1056 tris` | `dL=-0.0580`, `dS=0.1140`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `572 tris` | `dL=-0.0536`, `dS=0.1371`, `rgb=0.0917` | `PASS`
  - `outskirts_rubble`: `880 tris` | `dL=-0.0477`, `dS=0.0685`, `rgb=0.0814` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - `outskirts_rubble` deixou de parecer uma plataforma artificial e agora lê imediatamente como monte orgânico de escombros e madeira queimada na vista isométrica (`dS` melhorou de `0.0851` para `0.0685`).
  - A altura total do `rubble` passou ligeiramente do alvo (`0.729` m vs `~0.60` m) por causa da ponta inclinada da viga principal; e todos os 4 modelos ainda carecem da distribuição de musgo (`stone_moss`) nas bases/frestas e micro-escombros ao pé das estruturas.
- **Próximo ajuste (Iteração 7):**
  - Aplicar `stone_moss` nas bases e frestas das 4 peças, adicionar micro-escombros (e viga carbonizada encostada no arco, como na referência) ao pé de `wall_broken`, `arch_ruin` e `pillar`, e ajustar a altura da viga de `rubble` para `~0.60` m.

## Iteração 7/10 — Distribuição de Musgo (`stone_moss`) e Micro-Escombros na Base

- **Alterações aplicadas:**
  - Aplicado `stone_moss` nas bases, frestas e pedras de escombro das 4 peças.
  - Adicionados micro-escombros angulosos (`add_chipped_stone`) ao pé de `outskirts_wall_broken` (6 pedras), `outskirts_arch_ruin` (5 pedras + 1 viga carbonizada encostada no pilar direito, fiel à referência) e `outskirts_pillar` (4 pedras ao redor do plinto).
  - Expandido `outskirts_rubble` com 2 fragmentos extras de borda em musgo e reduzida a inclinação da viga principal (`0.729` m → `0.692` m).
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `1056 tris` | `dL=-0.0530`, `dS=0.0699`, `rgb=0.0905` | `PASS`
  - `outskirts_arch_ruin`: `1320 tris` | `dL=-0.0579`, `dS=0.1143`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `748 tris` | `dL=-0.0543`, `dS=0.1293`, `rgb=0.0931` | `PASS`
  - `outskirts_rubble`: `968 tris` | `dL=-0.0474`, `dS=0.0679`, `rgb=0.0813` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - Os micro-escombros e a viga inclinada no arco ancoraram muito bem os 4 modelos no chão, eliminando a sensação de recorte flutuante.
  - Na auditoria isométrica, alguns blocos inteiros de `stone_moss` posicionados no meio/topo (`Pillar_Shaft_2`, `Arch_Sp_L3`, `Wall_C1_3`) ficaram com aspecto de "bloco pintado de verde" no alto, quando na referência o musgo se concentra na base e frestas baixas. Além disso, o contraforte de `outskirts_pillar` em `-X` ficava oculto na vista isométrica (`+X, -Y`).
- **Próximo ajuste (Iteração 8):**
  - Concentrar `stone_moss` nas bases/frestas, reposicionar o contraforte de `outskirts_pillar` para a face `+X` visível na câmera isométrica, adicionar arranque lateral de muralha em `outskirts_arch_ruin` e ajustar `outskirts_rubble` para altura `~0.60` m.

## Iteração 8/10 — Auditoria de Silhueta Isométrica (`render_preview_iso`) vs. `crop_walls_arches.png`

- **Alterações aplicadas:**
  - Reposicionado o contraforte de `outskirts_pillar` da face `-X` (oculta) para a face `+X` visível na câmera isométrica do `GameTable3D`, com fresta de musgo na junção baixa (`Pillar_Moss_Crevice`).
  - Concentrado `stone_moss` nas bases e frestas baixas em `wall_broken`, `arch_ruin` e `pillar`, removendo blocos verdes deslocados no meio/topo.
  - Adicionado bloco de arranque lateral (`Arch_Stub_R`) à direita de `outskirts_arch_ruin` para transição natural com muralhas adjacentes.
  - Calibradas as inclinações das vigas de `outskirts_rubble`.
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `1056 tris` | `dL=-0.0531`, `dS=0.0700`, `rgb=0.0907` | `PASS`
  - `outskirts_arch_ruin`: `1364 tris` | `dL=-0.0579`, `dS=0.1130`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `792 tris` | `dL=-0.0543`, `dS=0.1299`, `rgb=0.0929` | `PASS`
  - `outskirts_rubble`: `968 tris` | `dL=-0.0473`, `dS=0.0661`, `rgb=0.0810` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - A leitura isométrica das 4 peças ficou coesa e fiel à referência: o contraforte de `pillar` agora aparece claramente na silhueta isométrica, o arco tem degraus e arranque de muralha idênticos ao espírito de `crop_walls_arches.png`, e o musgo parece natural nas bases.
  - Ainda vale engrossar sutilmente os chanfros (`0.022` → `0.026` m) nas fiadas principais da muralha para captar melhor o brilho frio do luar nas quinas, baixar a pedra de topo de `rubble` para fechar a altura próxima de `0.60` m, e travar o orçamento com `assert tris <= 1500`.
- **Próximo ajuste (Iteração 9):**
  - Refinar chanfros principais, calibrar a altura de `outskirts_rubble` e adicionar `assert tris <= sk.OUTSKIRTS_MAX_TRIS["wall"]` (1500) no pipeline de exportação.

## Iteração 9/10 — Refinamento de Chanfros e Validação Estrita do Orçamento (`<= 1500 tris`)

- **Alterações aplicadas:**
  - Adicionado `assert tris <= sk.OUTSKIRTS_MAX_TRIS["wall"]` (`1500` triângulos) diretamente no pipeline de construção em `build_walls.py`.
  - Refinados chanfros das fiadas principais de `outskirts_wall_broken` (`0.022` → `0.026` m) e das lascas/vigas de `outskirts_rubble` (`0.014` → `0.016` m e `0.010` → `0.012` m) para melhorar o recorte de luz nas arestas.
  - Calibrada a altura da pedra de coroamento de `outskirts_rubble` (`z = 0.43` → `0.37` m), reduzindo a altura total de `0.692` m para `0.638` m.
- **Triângulos e Métricas (`iso_vs_ref`):**
  - `outskirts_wall_broken`: `1056 tris` (≤ 1500 ✅) | `dL=-0.0531`, `dS=0.0696`, `rgb=0.0907` | `PASS`
  - `outskirts_arch_ruin`: `1364 tris` (≤ 1500 ✅) | `dL=-0.0579`, `dS=0.1130`, `rgb=0.0992` | `PASS`
  - `outskirts_pillar`: `792 tris` (≤ 1500 ✅) | `dL=-0.0543`, `dS=0.1299`, `rgb=0.0929` | `PASS`
  - `outskirts_rubble`: `968 tris` (≤ 1500 ✅) | `dL=-0.0468`, `dS=0.0664`, `rgb=0.0803` | `PASS`
- **Crítica visual honesta (lado a lado com `crop_walls_arches.png`):**
  - Os chanfros mais definidos nas quinas da muralha e dos escombros deram um recorte de luz de luar muito mais limpo sem aumentar a contagem de triângulos.
  - Todos os 4 modelos passaram com folga no `assert` de orçamento (`792` a `1364` triângulos) e nas métricas de paleta.
- **Próximo ajuste (Iteração 10):**
  - Polimento final com renderização de alta qualidade (`32` samples), `assert` explícito de aterramento `Z = 0` e `palette_status == "PASS"` em ambas as câmeras, exportação final `.glb`/`.blend` e síntese da evolução no log.

## Iteração 10/10 — Polimento Final, Validação Estrita e Exportação `.glb`/`.blend`

- **Alterações aplicadas:**
  - Renderização final com qualidade elevada (`32` samples em Cycles CPU com denoising).
  - Adicionados `assert` explícitos de aterramento (`abs(min_z) < 1e-4`), orçamento (`tris <= 1500`) e paleta (`palette_status == "PASS"` em ambas as câmeras `iso_vs_ref` e `r34_vs_ref`).
  - Exportação final dos 4 arquivos `.glb` em `apps/web/public/models/outskirts/` e `.blend` em `tools/blender-outskirts/blend/`.
- **Triângulos e Métricas Finais (`iso_vs_ref` / `r34_vs_ref`):**
  - `outskirts_wall_broken`: `1056 tris` (`3.557 × 1.176 × 1.489` m) | iso: `dL=-0.0531`, `dS=0.0694`, `rgb=0.0906` (`PASS`) | r34: `dL=-0.0560`, `dS=0.1232`, `rgb=0.0956` (`PASS`)
  - `outskirts_arch_ruin`: `1364 tris` (`3.438 × 1.384 × 2.447` m) | iso: `dL=-0.0579`, `dS=0.1137`, `rgb=0.0992` (`PASS`) | r34: `dL=-0.0632`, `dS=0.1817`, `rgb=0.1084` (`PASS`)
  - `outskirts_pillar`: `792 tris` (`1.195 × 1.139 × 1.954` m) | iso: `dL=-0.0543`, `dS=0.1304`, `rgb=0.0929` (`PASS`) | r34: `dL=-0.0617`, `dS=0.1871`, `rgb=0.1062` (`PASS`)
  - `outskirts_rubble`: `968 tris` (`1.993 × 1.452 × 0.638` m) | iso: `dL=-0.0468`, `dS=0.0668`, `rgb=0.0803` (`PASS`) | r34: `dL=-0.0505`, `dS=0.1128`, `rgb=0.0867` (`PASS`)
- **Crítica visual final:**
  - Todas as 4 peças formam um conjunto coeso de alvenaria medieval sombria fiel a `references/outskirts/crop_walls_arches.png`: arco românico vazado com 9 aduelas radiais e coroamento em degraus, muralha quebrada em fiadas alternadas com relevo real, pilar com plinto/contraforte visível na câmera isométrica e capitel lascado, e escombros orgânicos com pedras angulosas, musgo e vigas carbonizadas.

## Resumo da Evolução (Iteração 1 → Iteração 10)

| Ativo | Tris (Iter 1 → Iter 10) | Dimensões Finais (X × Y × Z m) | Iso `dL` / `dS` / `rgb` | Status |
| --- | --- | --- | --- | --- |
| `outskirts_wall_broken` | `132 → 1056` (≤ 1500) | `3.557 × 1.176 × 1.489` | `-0.0531 / 0.0694 / 0.0906` | `PASS` |
| `outskirts_arch_ruin` | `132 → 1364` (≤ 1500) | `3.438 × 1.384 × 2.447` | `-0.0579 / 0.1137 / 0.0992` | `PASS` |
| `outskirts_pillar` | `132 → 792` (≤ 1500) | `1.195 × 1.139 × 1.954` | `-0.0543 / 0.1304 / 0.0929` | `PASS` |
| `outskirts_rubble` | `132 → 968` (≤ 1500) | `1.993 × 1.452 × 0.638` | `-0.0468 / 0.0668 / 0.0803` | `PASS` |
