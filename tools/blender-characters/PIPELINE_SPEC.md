# Pipeline Padronizado de Personagens e Zumbis 3D (Zombicide)

Especificação oficial do fluxo de criação, texturização, rigging, animação e auditoria visual rigorosa de personagens e inimigos 3D em Blender 5.3 + `ffmpeg` + Three.js (`Debug Studio 3D`).

Este pipeline segue a arquitetura verificável de `tools/blender-outskirts/`, reforçada para malhas orgânicas com **descoberta automática de referências oficiais Black Plague (`-BP`)**, **assinatura cromática em 8 faixas**, **perfil de silhueta em 5 bandas**, **landmarks visuais bloqueantes** e detecção automatizada de artefatos de animação.

## Descoberta Obrigatória de Referências Oficiais (`-BP`)

Antes de modelar ou auditar qualquer personagem/zumbi, a IA **deve** localizar e carregar as referências oficiais do jogo no repositório:

- **Miniaturas 3D oficiais (escultura de referência de silhueta/volumes):** `references/cards/zombies/m*-BP*.webp` (ex.: `mAbomination-BP.webp`, `mFatty-BP.webp`, `mRunner-BP.webp`, `mWalkers-BP.webp`, `mNecromancer.webp`).
- **Arte oficial de conceito (cores, rosto, sangue e materiais):** `references/cards/zombies/f*-BP*.webp` e `references/cards/clean/survivors/black-plague/*.webp` (recortes limpos sem fundo vermelho).
- Quando existir miniatura oficial `m*-BP.webp`, a prancha de comparação sobe automaticamente para **5 painéis**: `Concept | Miniatura Oficial -BP | Frente 3D | 3/4 3D | Mesa Iso`.

## Regra de Iteração Obrigatória (5 a 20 iterações)

- **Mínimo:** `5` iterações de verificação/refinamento quando o modelo ou clipe está sendo construído ou calibrado.
- **Máximo:** `20` iterações por etapa crítica antes de escalar bloqueios estruturais ao usuário.
- Cada iteração gera artefatos numerados (`iter_01` ... `iter_20`) com prancha lado a lado (`_compare.png`), métricas quantitativas (`_metrics.json`) e veredito rigoroso (`PASS`, `WARN` ou `FAIL`).
- **Regra anti-falso-positivo:** médias globais de RGB ou altura nunca aprovam um modelo sozinhas. Qualquer falha em **assinatura cromática**, **proporção cintura/ombro** ou **landmark visual crítico** bloqueia o gate com `FAIL`.

## As 8 Etapas do Processo (0 a 7)

| Etapa | Nome | Skill correspondente | Gate de verificação obrigatória (Rigoroso) |
| --- | --- | --- | --- |
| **0** | Matriz de Ações & Arquétipo | `zombicide-char-01-spec-and-turnaround` | `archetypes.json` + `visual_specs/<id>.json`: arquétipo, ações compartilhadas vs. exclusivas, *sockets*, orçamento de triângulos e checklist de landmarks críticos. |
| **1** | Concept Art & Miniatura Oficial `-BP` | `zombicide-char-01-spec-and-turnaround` | Concept limpo + miniatura `m*-BP.webp` (quando existir) copiados para `previews/pipeline/references/`. |
| **2** | Blockout de Silhueta & Proporções | `zombicide-char-02-silhouette-blockout` | Prancha 5 painéis contra `m*-BP.webp`, perfil vertical em **5 bandas** (`head`, `shoulders`, `waist`, `hips`, `feet`, `waist_to_shoulder_ratio`) e altura do arquétipo. Reprova (`FAIL`) se proporção ou silhueta divergirem. |
| **3** | Detalhes, Landmarks, Topologia & UVs | `zombicide-char-03-detail-and-topology` | Checklist explícito de **landmarks visuais críticos** (ex.: capuz de carrasco, corda da forca, ossos quebrados, tanga rasgada; barba branca, peitoral de ferro, calça azul), polycount e `UVMap` + `UVMap_AO`. |
| **4** | Bloqueio de Cores & Assinatura Cromática | `zombicide-char-04-lookdev-and-textures` | **Assinatura cromática em 8 faixas** (`warm_skin_flesh`, `crimson_blood`, `green_olive_undead`, `neutral_white_grey`, `neutral_charcoal_iron`, `slate_blue`, etc.) + distância de histograma L1 (`hist_distance <= 0.48`). Reprova (`FAIL`) pele verde-orc genérica ou ausência de sangue/acentos obrigatórios. |
| **5** | Texturas PBR, Sujeira, Sangue & AO | `zombicide-char-04-lookdev-and-textures` | *Bake* de Cycles AO, camadas de desgaste/lama/sangue, Roughness/Metallic coerentes (iluminação nunca é fixa na malha; pertence ao *studio rig* e ao Three.js). |
| **6** | Rigging, Pesos & Sockets | `zombicide-char-05-rig-and-sockets` | Esqueleto canônico do arquétipo, máximo de 4 influências por vértice, *sockets* (`RightHand`, `LeftHand`, `Head`) e prancha de **poses de estresse** sem distorção. |
| **7** | Animações & Verificação de Artefatos | `zombicide-char-06-animations-and-qa` | Biblioteca de ações padronizadas (`repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, `beber_pocao`, `comer`, `abrir`, `magia`) + **tira de 5 quadros por clipe** + detecção automática de artefatos + validação no `Debug Studio 3D` via Playwright. |

## Verificação Automatizada de Artefatos de Animação

Para cada clipe do personagem (`repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, etc.), `audit_character.py` + `compare_character.py` executam:

1. **Tira visual de 5 quadros (Contact Sheet):** renderiza `0%`, `25%`, `50%`, `75%` e `100%` do clipe em ângulo 3/4 de estúdio neutro, empilhando lado a lado em PNG para inspeção direta pela IA e pelo usuário no Debug Studio.
2. **Contato com o chão (`grounding_min_z`):** detecta pés afundando abaixo do piso ou personagem flutuando acima da tolerância do arquétipo.
3. **Estabilidade de Bounding Box (`bbox_explosion_ratio`):** detecta membros esticados, vértices soltos ou explosões de *skinning* comparando a diagonal máxima com a pose base.
4. **Continuidade de Loop (`loop_seam_delta`):** para clipes em loop (`repouso`, `andar`, `correr`), compara a imagem do quadro `0%` com o quadro `100%` para evitar trancos visíveis.
5. **Verificação de Movimento Real (`motion_delta`):** garante que nenhum clipe esteja congelado (diferença visual mínima entre quadros).

## Integração com o Debug Studio 3D

Todos os artefatos do piloto e de novos personagens são publicados em `previews/pipeline/` com um manifesto em `previews/pipeline/pilot_manifest.json`.

Com `npm run dev` rodando, acesse diretamente:

- **Abominação (Pipeline QA):** `http://localhost:5173/debug/studio?modelo=abominacao&aba=pipeline`
- **Samson (Pipeline QA):** `http://localhost:5173/debug/studio?modelo=samson&aba=pipeline`
- **Inspetor 3D padrão:** `http://localhost:5173/debug/studio?modelo=abominacao`
