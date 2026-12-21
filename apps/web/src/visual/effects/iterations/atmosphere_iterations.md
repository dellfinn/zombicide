# Iterações Visuais — Atmosfera, Shader de Arredores & `OutskirtsRing`

Referência oficial: `references/outskirts/crop_atmosphere.png`  
Comparador: `tools/blender-outskirts/compare_visual.py scene`  
Viewport Playwright: `1600×900` (Vite dedicado em `http://127.0.0.1:5187/`)

## Iteração 1/10

- **O que mudou:**
  - Removida 100% a função `timber()` de `apps/web/src/visual/effects/mist.glsl` (mesa de madeira eliminada).
  - Introduzida função base `darkGroundBase()` em tons escuros `#11161c`–`#252c34` (espaço linear) e névoa grafite-azulada escura (`vec3(0.045, 0.062, 0.078)`), substituindo o azul-claro (`vec3(0.085, 0.158, 0.194)`).
  - Atualizada a cor do plano `veil` em `apps/web/src/visual/effects/Atmosphere.tsx` de `vec3(.19,.28,.34)` para `vec3(.045,.062,.078)` com opacidade reduzida.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1555` vs ref `0.1211` (`luma_delta`: `+0.0344`)
  - `mean_sat`: `0.2870` vs ref `0.3007` (`sat_delta`: `-0.0137`)
  - `rgb_distance`: `0.0595` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - A remoção da madeira e do azul lavado imediatamente trouxe o clima sombrio correto.
  - O solo ao redor ainda parece liso/nebuloso sem textura tátil de pedras; a névoa superior-esquerda está ligeiramente clara demais em relação à referência.
- **Próximo ajuste (Iteração 2):**
  - Implementar padrão procedural de paralelepípedos medievais irregulares em `mist.glsl` com juntas escuras, variação de albedo por pedra e escala proporcional a `DEFAULT_TILE_SIZE = 5.0`.

## Iteração 2/10

- **O que mudou:**
  - Substituída `darkGroundBase()` por `cobblestone()` em `apps/web/src/visual/effects/mist.glsl`, implementando paralelepípedos medievais irregulares via Voronoi/fiadas desalinhadas (`running-bond` com warp orgânico), juntas escuras (`mortarMask`) e granulação de pedra desgastada em escala proporcional a `DEFAULT_TILE_SIZE = 5.0`.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1578` vs ref `0.1211` (`luma_delta`: `+0.0367`)
  - `mean_sat`: `0.2872` vs ref `0.3007` (`sat_delta`: `-0.0135`)
  - `rgb_distance`: `0.0630` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - A comparação visual revelou que o `<shaderMaterial>` sem `key={mist}` não recompilou o programa WebGL via HMR apenas com a troca do string GLSL, mantendo praticamente a aparência da Iteração 1 (com `mean_luma` ainda `+0.0367` acima da referência).
  - Além disso, o contraste entre pedras e juntas precisa de iluminação direcional de bevel e menos cobertura uniforme de névoa para que os paralelepípedos fiquem claramente legíveis na visão ortográfica.
- **Próximo ajuste (Iteração 3):**
  - Adicionar `key={mist}` e `key={veil}` em `Atmosphere.tsx` para recompilação garantida de shaders.
  - Aprimorar `mist.glsl` misturando organicamente paralelepípedos com trechos de terra batida/lama escura desgastada via fBM multi-oitava e sombreamento direcional sutil nas bordas das pedras.

## Iteração 3/10

- **O que mudou:**
  - Adicionados `key={mist}` e `key={veil}` aos `<shaderMaterial>` em `Atmosphere.tsx`, garantindo recompilação imediata do shader.
  - Adicionada função `darkEarth()` + `fbm2()` em `mist.glsl` para mesclar organicamente paralelepípedos irregulares (`cobblestone()`) com trechos de terra batida/lama escura e limo discreto nas juntas, além de iluminação direcional de bevel no topo-esquerdo de cada pedra.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1569` vs ref `0.1211` (`luma_delta`: `+0.0358`)
  - `mean_sat`: `0.2848` vs ref `0.3007` (`sat_delta`: `-0.0159`)
  - `rgb_distance`: `0.0616` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Agora os paralelepípedos e manchas de terra aparecem de fato no chão ao redor do tabuleiro (visíveis nos quadrantes inferiores e direitos), com zero erros de console WebGL.
  - O contraste das pedras ainda está um pouco tímido sob o véu de névoa, e faltam as poças d'água escuras com reflexo frio de luar presentes na referência (`crop_atmosphere.png`).
- **Próximo ajuste (Iteração 4):**
  - Adicionar poças d'água escuras sutis nas depressões do terreno com bordas úmidas escurecidas e reflexo frio de luar/céu noturno, além de reforçar o contraste de bevel dos paralelepípedos.

## Iteração 4/10

- **O que mudou:**
  - Corrigida a invocação do Vite dedicado para apontar explicitamente para o root do worktree (com `--force`), garantindo que o navegador carregue exatamente `mist.glsl` e `Atmosphere.tsx` da branch `feat/outskirts-04-atmosphere`.
  - Adicionadas poças d'água escuras sutis nas depressões do terreno em `mist.glsl` (`puddleField` + `wetMargin` + `moonRefl` com micro-ondulações animadas), além de bordas úmidas escurecidas ao redor das poças e contraste de bevel reforçado nos paralelepípedos.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1271` vs ref `0.1211` (`luma_delta`: `+0.0060`)
  - `mean_sat`: `0.3218` vs ref `0.3007` (`sat_delta`: `+0.0211`)
  - `rgb_distance`: `0.0170` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Salto enorme de fidelidade: 100% da madeira sumiu, os paralelepípedos irregulares + terra batida escura aparecem com nitidez e o `rgb_distance` caiu de `0.0616` para `0.0170` (`luma_delta` em apenas `+0.0060`).
  - Os blocos de paralelepípedos estão ligeiramente grandes em comparação à referência, e as volutas de névoa de guerra baixa nas bordas ainda estão muito tímidas.
- **Próximo ajuste (Iteração 5):**
  - Refinar a escala dos paralelepípedos para blocos menores/mais finos e construir camadas de névoa de guerra baixa grafite-azulada (`mist.glsl` + plano `veil` em `Atmosphere.tsx`) com volutas fBM orgânicas sem lavar o contraste do tabuleiro.

## Iteração 5/10

- **O que mudou:**
  - Refinada a escala de `cobblestone()` para `vec2(2.20, 2.60)` (blocos menores e mais proporcionais à referência) e reestruturada a névoa em `mist.glsl` com dois drifts independentes (`driftA`/`driftB`) + camada secundária rente ao solo (`lowMist`) e `veil` com recorte de volutas (`smoothstep(.36, .78, w)`) em `Atmosphere.tsx`.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1271` vs ref `0.1211` (`luma_delta`: `+0.0060`)
  - `mean_sat`: `0.3220` vs ref `0.3007` (`sat_delta`: `+0.0213`)
  - `rgb_distance`: `0.0169` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Como o HMR de `.glsl?raw` não forçou reload completo do contexto WebGL sem recarregar a página, as métricas permaneceram quase idênticas à Iteração 4 (`rgb_distance: 0.0169`).
  - A partir da Iteração 6, faremos reload completo da página antes de cada captura para garantir visualização fiel das mudanças no shader.
  - Visualmente, falta ainda a vinheta profunda nos cantos externos e a sombra de contato integrando a borda do tabuleiro ao calçamento.
- **Próximo ajuste (Iteração 6):**
  - Adicionar vinheta radial/retangular suave escurecendo organicamente as bordas externas e sombra de contato (`boardAO`) junto à moldura do tabuleiro em `mist.glsl`.

## Iteração 6/10

- **O que mudou:**
  - Adicionada sombra de contato (`boardAO`) abraçando a moldura do tabuleiro e vinheta combinada radial/retangular (`outerRect` + `outerRad`) escurecendo organicamente os cantos externos em `mist.glsl`.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1271` vs ref `0.1211` (`luma_delta`: `+0.0060`)
  - `mean_sat`: `0.3219` vs ref `0.3007` (`sat_delta`: `+0.0212`)
  - `rgb_distance`: `0.0170` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - A borda segue dentro de `PASS`, porém detectamos que o servidor Vite manteve o módulo `mist.glsl?raw` em cache sem reiniciar entre as Iterações 4–6. Na Iteração 7 faremos reinício limpo do Vite com `--force` junto com a introdução de `outskirtsLayout.ts`, `OutskirtsRing.tsx` e os 4 pontos focais de luz âmbar quente.
- **Próximo ajuste (Iteração 7):**
  - Implementar `outskirtsLayout.ts` (determinístico via FNV-1a), `OutskirtsRing.tsx` (GLTFLoader resiliente + até 4 `pointLight` âmbar `#ff8b38`), integrar em `Atmosphere.tsx` e adicionar pools de luz âmbar (`uTorchPos`) no shader `mist.glsl` para iluminar os paralelepípedos e poças ao redor das tochas.

## Iteração 7/10

- **O que mudou:**
  - Criado `apps/web/src/visual/effects/outskirtsLayout.ts` (layout puro determinístico via hash FNV-1a, zero `Math.random()`, margem de segurança `>= 1.35`, distribuição de casas, muralhas/arcos/pilares/escombros, árvores/cercas e até 4 tochas/braseiros).
  - Criado `apps/web/src/visual/effects/OutskirtsRing.tsx` (carregador resiliente via `GLTFLoader` com cache por URL, `dispose()` ao desmontar, fallback silencioso para `.glb` ainda ausentes na Wave 1, e até 4 `pointLight` âmbar `#ff8b38`).
  - Reexportados `OutskirtsRing` e `outskirtsLayout` em `apps/web/src/visual/effects/index.ts`.
  - Integrado `<OutskirtsRing />` em `Atmosphere.tsx` e adicionados uniforms `uTorchPos[4]` / `uTorchCount` + iluminação âmbar quente nos paralelepípedos, poças e névoa local em `mist.glsl`.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1315` vs ref `0.1211` (`luma_delta`: `+0.0104`)
  - `mean_sat`: `0.3009` vs ref `0.3007` (`sat_delta`: `+0.0002`)
  - `rgb_distance`: `0.0271` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - O salto visual é enorme: os paralelepípedos em escala fina, a sombra de contato ao redor do tabuleiro, a vinheta profunda e os 4 pools de luz âmbar quente já se aproximam muito do clima de `crop_atmosphere.png`, com saturação praticamente idêntica (`sat_delta: +0.0002`) e zero erros de console dos `.glb` ausentes.
  - Entretanto, os halos âmbar das tochas estão ligeiramente largos demais, puxando `mean_r` (`0.1394` vs ref `0.1132`) e `mean_luma` (`+0.0104`) para cima, enquanto a referência mantém um equilíbrio frio azul-ardósia (`B > G > R`) na maior parte da borda.
- **Próximo ajuste (Iteração 8):**
  - Calibrar o raio dos halos âmbar para focos mais concentrados e intensos no núcleo, reforçar o balanço frio azul-ardósia da névoa e do luar nas pedras, e aproximar `mean_luma` e `rgb_distance` da referência.

## Iteração 8/10

- **O que mudou:**
  - Calibrados os halos das 4 tochas/braseiros em `mist.glsl` para focos mais concentrados (`exp(-d2 * 0.34)` e núcleo `exp(-d2 * 1.65)`), evitando aquecimento excessivo da média das bordas.
  - Recalibrado o balanço RGB das pedras, terra batida, poças e névoa de guerra para o perfil frio azul-ardósia (`B > G > R`) de `crop_atmosphere.png`, e ajustada a vinheta externa.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1219` vs ref `0.1211` (`luma_delta`: `+0.0008`)
  - `mean_sat`: `0.3591` vs ref `0.3007` (`sat_delta`: `+0.0584`)
  - `rgb_distance`: `0.0126` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Luminância praticamente cravada na referência (`luma_delta: +0.0008`) e `rgb_distance` excelente (`0.0126`).
  - A saturação HSV (`0.3591` vs `0.3007`) subiu ligeiramente porque os tons muito escuros das pedras e névoa ficaram um pouco azulados demais na razão `(B-R)/B`.
- **Próximo ajuste (Iteração 9):**
  - Refinar as partículas de brasa/cinza em `Atmosphere.tsx` (mistura sutil de brasas quentes e cinzas frias, respeitando `boardCenter`), reduzir o raymarch de névoa de 8 para 6 passos para melhor FPS, suavizar a transição junto à moldura do tabuleiro e reduzir levemente a saturação dos tons mais escuros para aproximar `mean_sat` de `0.30`.

## Iteração 9/10

- **O que mudou:**
  - Refinadas as partículas em `Atmosphere.tsx` para misturar brasas âmbar quentes e cinzas frias discretas (`emberMix`) respeitando `boardCenter` e `reducedMotion`, e alinhado o plano `veil` ao `boardCenter`.
  - Otimizado o raymarch de névoa em `mist.glsl` de 8 para 6 passos (reduzindo o custo de GPU do fragment shader ~25% mantendo a densidade visual via `lowMist`), suavizada a oclusão junto à moldura (`boardAO`) e dessaturados levemente os tons escuros de pedra/terra/névoa.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1222` vs ref `0.1211` (`luma_delta`: `+0.0011`)
  - `mean_sat`: `0.3169` vs ref `0.3007` (`sat_delta`: `+0.0162`)
  - `rgb_distance`: `0.0178` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Saturação e luminância convergiram muito bem (`luma_delta: +0.0011`, `sat_delta: +0.0162`), com partículas mais naturais e transição limpa ao redor da moldura do tabuleiro.
  - Um último ajuste sutil de balanço frio (`B > G > R`) na névoa de fundo e foco ligeiramente mais enxuto nos halos das tochas trará `rgb_distance` ainda mais próximo de zero.
- **Próximo ajuste (Iteração 10):**
  - Polimento final do balanço frio-ardósia na névoa e brilho focal das tochas, criação dos testes unitários em `tests/outskirts-layout.test.ts`, validação de `palette_status == PASS`, testes e build final.

## Iteração 10/10

- **O que mudou:**
  - Polimento final em `mist.glsl`: leve reforço frio azul-ardósia na névoa (`fogDark`/`fogLight`) e foco ligeiramente mais enxuto nos halos âmbar das tochas (`falloff * 0.045`, `core * 0.092`).
  - Criada a suíte de testes unitários `apps/web/src/visual/effects/tests/outskirts-layout.test.ts` (6 casos cobrindo determinismo FNV-1a, variação por seed, zero invasão em grades `1×2`, `2×2`, `2×3`, `3×3` e centro deslocado, teto `<= 4` luzes dinâmicas e categorias de assets).
  - Validação completa com `node --test` e `npm run build -w @vigilia/web`.
- **Métricas da borda (`outskirts_border_vs_ref`):**
  - `mean_luma`: `0.1221` vs ref `0.1211` (`luma_delta`: `+0.0010`)
  - `mean_sat`: `0.3241` vs ref `0.3007` (`sat_delta`: `+0.0234`)
  - `rgb_distance`: `0.0169` | `palette_status`: `PASS`
- **Análise visual honesta:**
  - Resultado final altamente fiel a `references/outskirts/crop_atmosphere.png`: 100% livre de madeira e da névoa azul-clara original, com paralelepípedos medievais irregulares em escala proporcional ao tabuleiro, terra batida orgânica, poças d'água escuras refletindo luar frio, névoa de guerra grafite-azulada em 6 passos otimizados, sombra de contato junto à moldura, vinheta profunda e 4 pontos focais de luz âmbar `#ff8b38` alinhados ao `OutskirtsRing`.
  - Luminância das bordas praticamente idêntica à referência (`luma_delta: +0.0010`), `rgb_distance: 0.0169`, `palette_status: PASS`.

---

## Resumo da Evolução (`iter_01` → `iter_10`)

| Iteração  | Foco Principal                                                           | `mean_luma` (Ref `0.1211`) | `luma_delta` | `sat_delta` | `rgb_distance` | Status |
| :-------- | :----------------------------------------------------------------------- | :------------------------: | :----------: | :---------: | :------------: | :----: |
| `iter_01` | Remoção de `timber()`, solo escuro base + névoa grafite                  |          `0.1555`          |  `+0.0344`   |  `-0.0137`  |    `0.0595`    | `PASS` |
| `iter_02` | Paralelepípedos procedurais irregulares (`cobblestone`)                  |          `0.1578`          |  `+0.0367`   |  `-0.0135`  |    `0.0630`    | `PASS` |
| `iter_03` | Mistura orgânica com terra batida (`darkEarth` + `fbm2`) e `key={mist}`  |          `0.1569`          |  `+0.0358`   |  `-0.0159`  |    `0.0616`    | `PASS` |
| `iter_04` | Poças d'água com reflexo frio de luar + Vite apontado ao worktree        |          `0.1271`          |  `+0.0060`   |  `+0.0211`  |    `0.0170`    | `PASS` |
| `iter_05` | Escala fina de pedras + névoa em camadas (`driftA`/`driftB` + `lowMist`) |          `0.1271`          |  `+0.0060`   |  `+0.0213`  |    `0.0169`    | `PASS` |
| `iter_06` | Sombra de contato (`boardAO`) + vinheta radial/retangular externa        |          `0.1271`          |  `+0.0060`   |  `+0.0212`  |    `0.0170`    | `PASS` |
| `iter_07` | `outskirtsLayout.ts`, `OutskirtsRing.tsx` e 4 luzes âmbar `#ff8b38`      |          `0.1315`          |  `+0.0104`   |  `+0.0002`  |    `0.0271`    | `PASS` |
| `iter_08` | Calibração RGB frio-ardósia + foco concentrado nos halos de tocha        |          `0.1219`          |  `+0.0008`   |  `+0.0584`  |    `0.0126`    | `PASS` |
| `iter_09` | Brasas/cinzas refinadas + raymarch 6 passos + ajuste de saturação        |          `0.1222`          |  `+0.0011`   |  `+0.0162`  |    `0.0178`    | `PASS` |
| `iter_10` | Polimento final, testes unitários e validação completa de build          |          `0.1221`          |  `+0.0010`   |  `+0.0234`  |    `0.0169`    | `PASS` |
