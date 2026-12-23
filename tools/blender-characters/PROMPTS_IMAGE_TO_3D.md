# Guia Completo e Prompts — Pipeline Gratuito Image-to-3D → Blender 5.3 → Three.js

Guia pronto para **qualquer agente de IA ou desenvolvedor** gerar personagens, zumbis e chefes 3D de alta qualidade para o projeto **Vigília de Cinzas (Zombicide)** usando apenas ferramentas gratuitas:

1. **Concept 2D limpo (Nano Banana / `image-generator`)**
2. **Image-to-3D gratuito (`tencent/Hunyuan3D-2.1` via Hugging Face ZeroGPU)**
3. **Otimização + correção de cabeça/olhos no Blender 5.3 (Draco + WebP + `bmesh` + smooth shading)**
4. **Auto-Rig local no Blender 5.3** reutilizando o esqueleto canônico e animações já existentes do jogo (sem precisar do Adobe Mixamo!)
5. **Auditoria automatizada (`audit_character.py`) + inspeção visual obrigatória**

---

## Fluxo em 5 Comandos (Copiar e Colar)

```bash
cd /Volumes/SSD/Projects/zombicide

# 0. Verificar se os Spaces gratuitos estão no ar (HF_TOKEN já lido de .env)
npm run 3d:check-spaces

# 1. Gerar o .glb bruto com textura PBR (use --shape-only se quiser gastar ~25s em vez de ~130s)
npm run 3d:generate -- --provider hunyuan3d-2.1 \
  --image previews/pipeline/generated/inputs/<id>_ref.png \
  --out previews/pipeline/generated/<id>_raw.glb

# 2. Otimizar no Blender 5.3 protegendo olhos/rosto + texturas 2048px WebP + Draco
npm run 3d:optimize -- \
  --input previews/pipeline/generated/<id>_raw.glb \
  --output previews/pipeline/generated/<id>_hq.glb \
  --archetype <humanoid_hero|humanoid_zombie|humanoid_brute|winged_quad_arm> \
  --max-tris 28000 \
  --max-texture-size 2048 \
  --report previews/pipeline/generated/<id>_hq_report.json

# 3. Auto-Rig local reutilizando o esqueleto canônico do projeto (100% grátis, sem Mixamo)
npm run 3d:rig -- \
  --input previews/pipeline/generated/<id>_hq.glb \
  --template-rig previews/<herois|inimigos>/<template>.glb \
  --output previews/pipeline/generated/<id>_rigged.glb \
  --archetype <archetype> \
  --max-texture-size 2048 \
  --report previews/pipeline/generated/<id>_rig_report.json

# 3B. (Opcional — Recomendado para Heróis Humanos) Gerar cabeça/busto em alta resolução
#     a partir do close-up 2D (Template 1B) e enxertar no corpo rigado no Blender 5.3:
#     (No ZeroGPU gratuito use --provider hunyuan3d-2.1; no HF PRO ou Colab L4/A100 pode usar trellis2)
npm run 3d:generate -- --provider hunyuan3d-2.1 --fallback \
  --image previews/pipeline/generated/inputs/<id>_3d_head_ref.png \
  --out previews/pipeline/generated/<id>_head_raw.glb

npm run 3d:graft-head -- \
  --body-input previews/pipeline/generated/<id>_rigged.glb \
  --head-input previews/pipeline/generated/<id>_head_raw.glb \
  --output previews/pipeline/generated/<id>_head_grafted.glb \
  --report previews/pipeline/generated/<id>_head_graft_report.json

# 4. Auditoria de malha, ossos, sockets e animações no Blender 5.3
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python tools/blender-characters/audit_character.py -- \
  --id <id>_qa --label "<Nome>" --archetype <archetype> \
  --model previews/pipeline/generated/<id>_rigged.glb \
  --anim previews/animacoes/<template>.glb \
  --visual-spec tools/blender-characters/visual_specs/<template>.json \
  --out-dir previews/pipeline/<id>_qa \
  --iterations 5 --size 320
```

> **Regra de segurança:** nunca sobrescreva os `.glb` ativos em `previews/herois/` ou `previews/inimigos/` antes de inspecionar visualmente os renders (turnaround, close-up do rosto e tiras de animação).

---

## Templates de Prompt para Nano Banana (`image-generator`)

### 1. Sobrevivente / Herói (`humanoid_hero`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of [NOME DO HERÓI], ideal as input for Image-to-3D reconstruction.

Inspect these reference files first if available:
- [CAMINHO DO CONCEPT LIMPO EM references/cards/clean/survivors/black-plague/<id>.webp]

Required visual design (realistic PBR dark-fantasy miniature / ZBrush game-asset render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular base, NO text, NO logos, NO watermarks, NO comic black outlines, NO weapons held in hands (empty hands so equipment sockets work in 3D).
- Full body completely visible from top of hair/hat to soles of boots, centered with ~12% white padding on all four sides.
- Pose: Neutral A-pose, arms angled outward ~30 degrees away from torso, open relaxed hands with fingers clearly separated, feet planted shoulder-width apart pointing straight forward.
- Key landmarks: [LISTE 4–6 LANDMARKS: cabelo/barba, tipo de armadura/tecido, cores exatas, botas, bolsa/bainha].
- Lighting & finish: Even neutral studio softbox PBR lighting with crisp surface sculpting and natural roughness variation (skin, leather, metal, cloth), zero crushed black shadows.
```

### 1B. Close-up do Rosto / Busto para Enxerto 3D (`humanoid_hero` — Nano Banana)

> **Por que usar este segundo prompt?** Numa imagem de corpo inteiro (`1024px`), o rosto humano ocupa apenas ~80×80 pixels, o que deixa olhos, nariz e boca borrados no Image-to-3D. Gerando este close-up separado e enxertando com `npm run 3d:graft-head`, a IA dedica 100% da resolução geométrica e da textura PBR (`2048px`) ao rosto e cabelo.

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character HEAD-AND-NECK BUST CLOSE-UP studio render (straight front view, eye-level, symmetrical orthographic-like framing, centered with ~14% pure white margin) of [NOME DO HERÓI], matching the exact face, skin tone, hair color/style, and age of the full-body reference, ideal as input for Image-to-3D head reconstruction.

Inspect these reference files first if available:
- [CAMINHO DO RENDER DE CORPO INTEIRO EM previews/pipeline/generated/inputs/<id>_3d_ref.png]
- [CAMINHO DO CONCEPT LIMPO EM references/cards/clean/survivors/black-plague/<id>.webp]

Required visual design (realistic PBR dark-fantasy miniature / ZBrush head-bust render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO pedestal, NO plinth, NO torso/shoulders below the collarbone, NO weapons, NO hands, NO text, NO logos, NO comic black outlines.
- Framing: Clean bust cut strictly at the base of the neck / top of the collarbones (full head, ears, hair volume, and bare neck completely visible inside the frame with ~14% white padding on all four sides).
- Expression & pose: Neutral forward-facing gaze, mouth closed or slightly relaxed, head level (zero tilt, zero 3/4 turn) for clean alignment onto the rigged body.
- Facial landmarks: [LISTE 4–6 DETALHES DO ROSTO: cor/formato dos olhos, sardas/cicatrizes/barba, tom de pele, penteado e cor exata do cabelo, formato do nariz/lábios].
- Lighting & finish: Even neutral studio softbox PBR lighting with crisp eyelid, iris, brow, lip, and hair-strand sculpting, matte-natural skin roughness (no plastic gloss, no crushed black shadows under the chin or eyes).
```

### 2. Zumbi Humanoide — Lerdo / Corredor / Balofo (`humanoid_zombie`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of a medieval undead [Lerdo / Corredor / Balofo] zombie, ideal as input for Image-to-3D reconstruction.

Required visual design (realistic PBR dark-fantasy miniature render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular base, NO text, NO logos, NO watermarks, NO black outlines, NO floating debris or smoke.
- Full body visible from head to bare toes/boots, centered with ~12% white padding around all sides.
- Pose: Front-facing zombie A-pose with arms separated away from torso, hands/claws clearly visible, legs slightly apart for clean silhouette separation.
- Palette & details: Pale necrotic/bruised medieval undead skin, tattered muted wool/linen rags with mud grime, dried dark crimson blood around mouth/hands/chest, sharp readable eyes and snarling jaw (clean high-contrast facial sculpture so Image-to-3D preserves eye sockets).
- Lighting: Even neutral studio softbox PBR lighting without harsh dark shadows over the face.
```

### 3. Abominação / Brutamontes (`humanoid_brute`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of a colossal medieval undead Abomination brute boss monster, ideal as input for Image-to-3D reconstruction.

Inspect these reference files first if available:
- references/cards/zombies/mAbomination-BP.webp (official miniature sculpt silhouette)
- references/cards/zombies/fAbomination-BP.webp (official color palette)

Required visual design (realistic PBR dark-fantasy miniature / ZBrush game-asset render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular plastic base, NO text, NO logos, NO watermarks, NO comic outlines, NO floating smoke/ribbons.
- Full body completely visible from top of hood to bare toes, centered with ~12% white padding on all four sides.
- Pose: Wide menacing front-facing brute A-pose with massive arms separated far away from the torso and head so fists/forearms never merge into ribs or skull.
- Proportions & landmarks: [LISTE PROPORÇÕES E 5–6 LANDMARKS: capuz, corda, ossos quebrados, tanga, cicatriz, cor da pele e pontos de sangue].
- Lighting: Even neutral studio softbox PBR lighting so eye sockets, teeth, rope braids, muscle veins, and torn cloth edges read sharply.
```

### 4. Chefe Especial (`winged_quad_arm` ou custom)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of [NOME DO CHEFE], ideal as input for Image-to-3D reconstruction.
- Pure solid flat white background (#FFFFFF), NO shadow, NO base, NO text, NO logos, NO comic outlines.
- All limbs/wings spread widely outward with clear empty white space between every limb, torso, and head.
- Crisp high-contrast facial anatomy and clear PBR material separation (metal, bone, leather, cloth, flesh).
```

---

## Checklist Anti-Artefato (e Como Corrigir Olhos/Rosto de Graça no Blender)

| Problema | Causa comum | Correção 100% gratuita |
| :--- | :--- | :--- |
| **Rosto humano sem nitidez em corpo inteiro** | O rosto ocupa apenas ~80 px na imagem full-body | Gere um segundo render com o **Template 1B (Close-up do Rosto/Busto)**, rode `3d:generate` para `<id>_head_raw.glb` e enxerte a cabeça no corpo rigado com `npm run 3d:graft-head`. |
| **Olhos borrados / esmagados** | Decimação agressiva no corpo inteiro + textura `1024px` | O `npm run 3d:optimize` agora ativa `--preserve-head-detail` (protege vértices da cabeça/olhos durante a decimação) e `--clean-mesh` (`bmesh` merge-by-distance + recálculo de normais). Use `--max-tris 28000 --max-texture-size 2048`. |
| **Sombreado facetado (low-poly)** | Normal plana após decimação | O `optimize_for_web.py` aplica *smooth shading* por padrão (use `--flat-shading` somente se quiser facetado). |
| **Braços/mãos colados no tronco** | Pose fechada na imagem de entrada | Regenere o concept 2D com braços bem abertos em **A-pose** e fundo `#FFFFFF` puro. |
| **Texturas de fundo vazando no boneco** | Concept com fundo colorido (ex.: fundo vermelho de carta `f*-BP.webp`) | Sempre gere/recorte em fundo `#FFFFFF` puro antes de rodar `3d:generate`. |
| **Modelo virado de lado ou costas** | Convenção de eixo da IA geradora | Rode `npm run 3d:optimize` (ou `3d:rig`) com `--rotate-y 90`, `--rotate-y 180` ou `--rotate-y -90` (local, sem gastar cota). |
| **Peças soltas paradas na animação** | Bone Heat deixa poucos vértices sem peso | O `autorig_character.py` detecta e preenche automaticamente vértices sem peso usando o solver `capsule-distance`, garantindo `unweighted_after: 0` e `max_influences <= 4`. |
| **Olhos pouco brilhantes na mesa isométrica** | Albedo PBR sozinho não emite luz | Opcionalmente, adicione dois pequenos marcadores/emissão âmbar no Blender (`Principled BSDF → Emission Strength`) — grátis e imediato. |

---

## Cota Gratuita Hugging Face ZeroGPU & Lotes no Google Colab (Resumo Prático)

- **Google Colab (melhor opção para lotes — incluído no Google AI Pro):** 200 unidades/mês com GPUs **L4 (24 GB)** e **A100 (40–80 GB)**! Empacote as imagens com `npm run 3d:colab-pack` (emite `qualityTier` no manifesto), rode [colab/zombicide_batch_3d_colab.ipynb](colab/zombicide_batch_3d_colab.ipynb) no preset padrão **`AUTO_BY_ARCHETYPE` na L4** (~3,0–3,5 unidades para os 18 personagens, com fallback anti-OOM automático) e importe tudo (otimização por tier + Normal Map Sobel `0.55` + auto-rig + turntable) com `npm run 3d:colab-import -- --zip ~/Downloads/zombicide_outputs_batch.zip`. Passo a passo e tabela de custos em [colab/README.md](colab/README.md).
- **Conta gratuita Hugging Face (com `HF_TOKEN` no `.env`):** **300 s (5 min) por janela rolante de 24 h**.
- **1 personagem com textura PBR completa (`hunyuan3d-2.1`):** reserva `270 s` e costuma consumir **~120–140 s reais** (sobra tempo para ~1 `--shape-only` rápido no mesmo dia, ou espere renovar 24 h para o próximo PBR completo).
- **Lotes maiores sem pagar:** use um notebook gratuito no **Kaggle** (30 h/semana de GPU grátis) ou **Google Colab** para gerar vários `.glb` texturizados e passe todos localmente por `npm run 3d:optimize` + `npm run 3d:rig`.
- **Adobe Mixamo:** não precisa criar conta nem usar Mixamo para atualizar personagens existentes (o `npm run 3d:rig` reaproveita os esqueletos canônicos do repositório). Use o Mixamo apenas se quiser baixar **animações inéditas** que ainda não existem em `previews/animacoes/`.
