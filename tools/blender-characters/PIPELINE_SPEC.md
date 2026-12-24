# Pipeline Padronizado de Personagens e Zumbis 3D (Zombicide)

Especificação oficial do fluxo de criação, texturização, rigging, animação e auditoria visual rigorosa de personagens e inimigos 3D em Blender 5.3 + `ffmpeg` + Three.js (`Debug Studio 3D`).

Este pipeline segue a arquitetura verificável de `tools/blender-outskirts/`, reforçada para malhas orgânicas com **descoberta automática de referências oficiais Black Plague (`-BP`)**, **assinatura cromática em 8 faixas**, **perfil de silhueta em 5 bandas**, **landmarks visuais bloqueantes** e detecção automatizada de artefatos de animação.

## Descoberta Obrigatória de Referências Oficiais (`-BP`) & Etapa 1B (Nano Banana)

Antes de modelar ou auditar qualquer personagem/zumbi, a IA **deve** localizar e carregar as referências oficiais do jogo no repositório:

- **Miniaturas 3D oficiais (escultura de referência de silhueta/volumes):** `references/cards/zombies/m*-BP*.webp` (ex.: `mAbomination-BP.webp`, `mFatty-BP.webp`, `mRunner-BP.webp`, `mWalkers-BP.webp`, `mNecromancer.webp`).
- **Arte oficial de conceito (cores, rosto, sangue e materiais):** `references/cards/zombies/f*-BP*.webp` e `references/cards/clean/survivors/black-plague/*.webp` (recortes limpos sem fundo vermelho).
- **Etapa 1B — Miniatura & Turnaround Sintéticos (Nano Banana):** quando o personagem **não** possui miniatura oficial `m*-BP.webp` (caso dos sobreviventes como **Samson** e chefes inéditos), gerar via Nano Banana a partir do concept oficial:
  1. `previews/pipeline/references/synth_<id>_miniature_turnaround.jpg` — escultura cinza fosca estilo miniatura CMON/Black Plague em **A-pose neutra** (Frente, Perfil e Costas, mãos vazias sem arma).
  2. `previews/pipeline/references/synth_<id>_apose_turnaround.jpg` — turnaround colorido ortográfico em A-pose neutra para travar paleta, costas da armadura e materiais.
  - Sempre separar arquivos oficiais (`references/cards/...`) dos sintéticos (`synth_*`) e validar os landmarks críticos contra o concept antes de iniciar a Etapa 2.
- Quando existir miniatura oficial `m*-BP.webp` ou sintética `synth_<id>_miniature_turnaround.jpg`, a prancha de comparação sobe automaticamente para **5 painéis**: `Concept | Miniatura -BP | Frente 3D | 3/4 3D | Mesa Iso`.

## Regra de Iteração Obrigatória (5–20 global, calibrada por etapa)

- **Orçamento por etapa (evita loops infinitos e foca onde gera resultado):**
  - **Etapa 2 (Silhueta & Blockout):** `5–15` iterações.
  - **Etapa 3 (Detalhes, Landmarks & Topologia):** `5–15` iterações.
  - **Etapas 4–5 (Cores, PBR, Sujeira & Sangue):** `5–10` iterações.
  - **Etapas 6–7 (Rigging, Pesos & Animações):** `3–10` iterações.
- **Teto rígido de auditoria:** mínimo `5`, máximo `20` iterações por execução (`iter_01`..`iter_20`), somando ~20–50 iterações reais no ciclo completo de um personagem.
- **Uso opcional do Blender MCP ao vivo:** durante modelagem/refinamento interativo, o Blender MCP (`blender_viewport_snapshot` + `blender_execute_python`) acelera as iterações visuais para segundos; o `audit_character.py` headless permanece como gate final reproduzível para o Debug Studio 3D.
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

## Geração Gratuita Image-to-3D + Otimização Web (Three.js + Draco/WebP)

Para malhas orgânicas de alta qualidade (miniaturas, monstros e personagens) sem depender de GPU local nem esculpir por código puro, o repositório disponibiliza um fluxo gratuito via **Hugging Face ZeroGPU** + **Blender 5.3 headless** + **`DRACOLoader` local no Three.js**:

```sh
# 1. Conferir disponibilidade ao vivo dos Spaces gratuitos (Hunyuan3D-2.1, 2mv, 2 e TRELLIS.2)
npm run 3d:check-spaces

# 2. Gerar um .glb bruto a partir de imagem limpa (com fallback automático entre Spaces)
npm run 3d:generate -- --provider hunyuan3d-2.1 --fallback \
  --image references/cards/zombies/mAbomination-BP.webp \
  --out previews/pipeline/generated/abom_raw.glb

# 3. Otimizar um .glb existente para Three.js (cabeça/olhos protegidos, bmesh cleanup, smooth shading, Draco + WebP)
npm run 3d:optimize -- \
  --input previews/pipeline/generated/abom_raw.glb \
  --output previews/pipeline/generated/abom_hq.glb \
  --archetype humanoid_brute \
  --max-tris 28000 \
  --max-texture-size 2048

# 4. Auto-Rig local no Blender 5.3 reaproveitando o esqueleto canônico (sem precisar do Mixamo)
npm run 3d:rig -- \
  --input previews/pipeline/generated/abom_hq.glb \
  --template-rig previews/inimigos/abominacao.glb \
  --output previews/pipeline/generated/abom_rigged.glb \
  --archetype humanoid_brute

# 5. Refinamento pós-IA unificado (ilhas flutuantes + proteção cabeça/mãos + ajuste 15 ossos de mão + anti-bleeding + delighting facial + Hand-BMC)
npm run 3d:refine-post-ai -- \
  --id samson \
  --input previews/pipeline/generated/samson_raw.glb \
  --template-rig previews/herois/samson.glb \
  --archetype humanoid_hero \
  --face-mode hero \
  --validate-hands

# 6. Extrair caches de mãos em Blender 5.3 headless e validar empunhadura Hand-BMC (6/6 PASS)
npm run 3d:validate-hands

# 7. Executar o pipeline completo de geração + otimização (sem sobrescrever os 106 GLBs ativos)
npm run 3d:pipeline -- --id abominacao_v2 --archetype humanoid_brute --fallback \
  --image references/cards/zombies/mAbomination-BP.webp
```

- **Prompts prontos e guia anti-artefato:** veja [PROMPTS_IMAGE_TO_3D.md](PROMPTS_IMAGE_TO_3D.md) (templates Nano Banana, preservação de olhos/rosto, cota ZeroGPU e fluxo completo para qualquer IA).
- **Lotes rápidos no Google Colab (L4/A100 — ideal com Google AI Pro):** veja [colab/README.md](colab/README.md) e o notebook [colab/zombicide_batch_3d_colab.ipynb](colab/zombicide_batch_3d_colab.ipynb) com o preset padrão `AUTO_BY_ARCHETYPE` na L4 (~3,0–3,5 unidades para 18 personagens, fallback anti-OOM) e os comandos `npm run 3d:colab-pack` / `npm run 3d:colab-import` (aplica orçamento por tier `28k`/`16k` e Normal Map Sobel automático).
- **Refino facial local:** `npm run 3d:refine-face -- --input <rigged.glb> --output <refined.glb> --mode <abomination|hero>` (`abomination` adiciona olhos emissivos/dentes 3D; `hero` aplica *delighting* de sombras faciais + normal map Sobel suavizado com pele amortecida).
- **Validação visual antes/depois no Debug Studio 3D:** após `3d:refine-post-ai` e `3d:validate-hands` (`6/6 PASS`), inspecionar via Playwright (`tests/visual-equipment-qa.spec.ts` ou `scripts/capture-hand-qa.mjs`) em `http://localhost:5173/debug/studio?modelo=<id>` antes de promover qualquer `.glb` para `previews/`.

## Pipeline Pós-IA v2: Canonical Head & Hands Swap + Validação Estrita (`FrontSide`)

Para eliminar rostos deformados de IA, mãos fundidas, furos de `FrontSide` em armaduras e *spikes* em saias/capas durante animações:

1. **Preservação de normais em malhas não-manifold (`optimize_for_web.py`):** `bmesh.ops.recalc_face_normals` agora é estritamente *opt-in* (`--recalc-normals`, padrão desligado). Recalcular normais globalmente em malhas pós-IA inverte faces e gera buracos visíveis no Three.js (`THREE.FrontSide`).
2. **Substituição Anatômica de Rosto, Olhos 3D e Mãos (`swap_canonical_head_hands.py`):**
   - Extrai do doador canônico (`previews/pipeline/backup_legacy_glbs/herois/<id>.glb`) a malha frontal unificada de rosto (`face` + `lip`), globos oculares 3D (`Canon_Eyes`) e íris 3D (`Canon_Irises`), centralizados estritamente no osso `Head` com recuo suave do rosto de IA e textura sRGB 512×512 (sobrancelhas, pálpebras com sombra suave, nariz, lábios e cor de pele casada com o pescoço).
   - Extrai apenas as mãos canônicas de 5 dedos (excluindo braceletes legados), corta o antebraço da IA com `bmesh.ops.bisect_plane` localizado (borda limpa, sem dentes de serra), afunila os últimos `3,0 cm` do antebraço para o anel exato do punho e insere um colar interno (`Canon_LeftWristBridge` / `Canon_RightWristBridge`) alinhado ao punho.
   - Equilibra automaticamente a malha total para `<= 28.500` triângulos, aplica suavização laplaciana topológica segura nos pesos de saia/capa e limita `Metallic <= 0.48` (evitando efeito cromado preto sob WebGPU).
3. **Gate Estrito de Validação (`validate_character_strict.py`):**
   - Simula o *backface culling* `FrontSide` do Three.js diretamente no Cycles (`ShaderNodeNewGeometry.Backfacing -> Transparent BSDF`).
   - Valida altura (`±0,04 m`), contato com o piso (`|min_z| <= 0,03 m`), orçamento (`<= 30.000` triângulos), esqueleto de 53 ossos com 30 ossos de dedos e *sockets*, além de gerar prancha de 4 painéis (`Frente FrontSide | 3/4 | Close Rosto | Close Mão`) e render de 3 clipes animados (`repouso`, `andar`, `atacar`) verificando ausência de *spikes*.

```sh
# Exemplo unificado (swap anatômico + validação estrita FrontSide/animação):
python3 tools/blender-characters/refine_post_ai.py \
  --id ann \
  --input previews/pipeline/backup_legacy_glbs/herois_pre_refine/ann.glb \
  --template-rig previews/pipeline/backup_legacy_glbs/herois/ann.glb \
  --skip-face-refine \
  --swap-head-hands \
  --hand-style gauntlet \
  --skin-rgb 0.74,0.53,0.42 --iris-rgb 0.25,0.14,0.08 --brow-rgb 0.14,0.09,0.06 \
  --strict-validate --anim-glb previews/animacoes/ann.glb --target-height 1.76
```
- **Cota ZeroGPU:** `generate_image_to_3d.py` carrega `HF_TOKEN` automaticamente do arquivo `.env` na raiz do projeto (permissão `600`, ignorado pelo Git). Contas gratuitas têm **300 s/dia** (janela rolante de 24 h).
- **Carregamento Draco no Three.js:** `apps/web/src/visual/assets/assetLoader.ts` configura `DRACOLoader` apontando para `/draco/`, e o plugin `vigilia-draco-decoders` em `apps/web/vite.config.ts` serve/copia `draco_decoder.js`, `draco_decoder.wasm` e `draco_wasm_wrapper.js` localmente (sem CDN externo).
- **Segurança dos assets ativos:** a saída padrão vai para `previews/pipeline/generated/`, preservando os 106 GLBs ativos em `previews/`.
