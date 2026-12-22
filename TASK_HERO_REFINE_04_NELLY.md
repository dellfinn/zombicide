# Task 04 — Refinamento Pós-IA, Melhorias Manuais no Blender e Validação: Nelly (`nelly`)

## Contexto
- Leia `AGENTS.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Os 6 heróis principais em `previews/herois/*.glb` ainda estão usando a exportação de 2026-12-21 (`*_3d_colab_rigged.glb`), **anterior** ao pipeline de refinamento pós-IA (`refine_post_ai.py`, commit `7dc4e126`).
- O trabalho foi dividido em **6 agentes paralelos** (1 por herói: `ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`). Sua missão exclusiva é executar o fluxo completo de refinamento, inspeção visual, **melhorias manuais no Blender 5.3** (`/Applications/Blender.app/Contents/MacOS/Blender`), validação técnica/visual e promoção segura da **Nelly (`nelly`)**.
- **Arquivos locais modificados fora do seu escopo (NÃO tocar nem reverter):** alterações existentes em `apps/web/**`, `previews/equipamentos/**`, `tools/blender-equipment/**` e nos outros 5 heróis em `previews/herois/`.

## Contrato Compartilhado (Idêntico nos 6 Workstreams)
1. **Orçamento WebGPU / 120 FPS (glTF 2.0 PBR padrão):**
   - `Principled BSDF` -> `MeshStandardMaterial` (sem extensões exóticas fora de `KHR_draco_mesh_compression` e `EXT_texture_webp`).
   - Triângulos finais: `<= 28.000` (protegendo densidade da cabeça/olhos e mãos/dedos).
   - Texturas: WebP até `2048px` (qualidade `85–88`), Draco nível `6`.
   - Tamanho alvo do `.glb` final: `~1.0–2.2 MB` (teto rígido `< 3.0 MB`).
2. **Rig Canônico e Contratos de Socket:**
   - Esqueleto canônico de **53 bones** (incluindo os **15 bones de dedos** por mão) compatível com `previews/animacoes/*.glb`.
   - Sockets obrigatórios `RightHandSocket` e `LeftHandSocket` centralizados na palma/empunhadura, sem offset lateral visível ao acoplar armas de `previews/equipamentos/`.
   - Pés apoiados em `Y = 0` (glTF +Y-up), X/Z centrados, altura exata de `tools/image-generation/manifest.json`.
3. **Diretório de Staging e Isolamento Paralelo:**
   - Todo artefato intermediário, script manual de Blender (`manual_refine_<id>.py`), relatório JSON e PNG de QA deve ficar em `previews/pipeline/generated/heroes_refined/<id>/`.
   - **CRÍTICO (anti-colisão em `/tmp`):** ao rodar `extract_hand_caches.py`, passe sempre caminhos exclusivos com sufixo `_<id>` (`--vert-cache /tmp/hero_hand_verts_<id>.json --edge-cache /tmp/hero_hand_edges_<id>.json --defs-cache /tmp/hero_15bone_defs_<id>.json --equip-cache /tmp/equip_meshes_<id>.json`) para não sobrescrever caches dos outros 5 agentes paralelos.
4. **Renderização Headless no macOS:**
   - No sandbox macOS, `BLENDER_EEVEE` pode falhar com `Could not initialize Metal`. Use **`CYCLES` em `CPU`** (16–32 samples, denoiser desligado ou rápido) para todos os renders de QA em Blender headless.
   - Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
5. **Promoção e Backup Individual:**
   - Somente após aprovação visual dos renders de QA (turnaround + close-up facial + encaixe de arma + pose animada) e aprovação das validações automatizadas:
     1. Faça backup do GLB atual (`previews/herois/<id>.glb`) em `previews/pipeline/backup_legacy_glbs/herois_pre_refine/<id>.glb` (se ainda não existir).
     2. Copie o GLB final aprovado para `previews/herois/<id>.glb`.
   - Não rode `git commit` nem altere scripts compartilhados em `tools/blender-characters/*.py`. A validação global unificada (`npm run 3d:validate-hands` + `npm --prefix apps/web run build`) será feita uma vez após os 6 agentes concluírem.

## Propriedade Exclusiva de Arquivos (Task 04 — Nelly)
- **Permitido criar/editar:**
  - `previews/pipeline/generated/heroes_refined/nelly/**` (GLBs intermediários/finais, JSONs de relatório, script `manual_refine_nelly.py`, script de QA `render_qa_nelly.py`, PNGs de QA antes/depois)
  - `previews/pipeline/backup_legacy_glbs/herois_pre_refine/nelly.glb`
  - `previews/herois/nelly.glb`
  - `/tmp/hero_*_nelly.json`
- **Proibido tocar:**
  - `previews/herois/{ann,baldric,clovis,samson,silas}.glb`
  - `previews/pipeline/generated/heroes_refined/{ann,baldric,clovis,samson,silas}/**`
  - `tools/blender-characters/*.py`, `tools/blender-equipment/**`, `apps/web/**`, `previews/equipamentos/**`, `previews/animacoes/**`, `previews/pipeline/pilot_manifest.json`

## Perfil Específico da Nelly (`nelly`)
- **Entrada bruta (Hunyuan3D Colab):** `previews/pipeline/generated/nelly_3d_colab_raw.glb`
- **Template de rig canônico:** `previews/herois/nelly.glb` (ou `previews/pipeline/backup_legacy_glbs/herois/nelly.glb`)
- **Arte oficial de referência:** `references/cards/clean/survivors/black-plague/nelly.webp`
- **Turntable legado para comparação (antes):** `previews/pipeline/generated/nelly_3d_colab_turntable.png`
- **Altura canônica (`manifest.json`):** **`1.75 m`** (`character_scale_override: 0.95`)
- **Pontos críticos de inspeção visual e correção manual para a Nelly:**
  - Sombras escuras marcadas ao redor dos olhos, nariz e boca (ponto mais visível no turntable legado).
  - Cabelo ruivo e expressão facial: garantir pele suave sem ruído Sobel e sem manchas escuras assadas.
  - **Saia longa e avental:** alto risco de weight-bleeding cruzado entre perna esquerda/direita e distorção da barra ao caminhar (`walk`).
  - Diferenciação PBR manual entre pele facial/braços, tecido do vestido/avental (matte), espartilho/couro e botas.
  - Alinhamento de `RightHandSocket` e `LeftHandSocket` na palma das mãos (testar com `previews/equipamentos/adaga.glb` e `previews/equipamentos/espada-curta.glb`).

## Passo a Passo Obrigatório
1. **Baseline de 3 etapas preservando altura exata (`1.75 m`):**
   - **Atenção:** execute as 3 etapas diretamente com `--target-height 1.75`:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
     mkdir -p previews/pipeline/generated/heroes_refined/nelly

     python3 tools/blender-characters/optimize_for_web.py \
       --input previews/pipeline/generated/nelly_3d_colab_raw.glb \
       --output previews/pipeline/generated/heroes_refined/nelly/nelly_refined_hq.glb \
       --archetype humanoid_hero --target-height 1.75 --max-tris 28000 \
       --max-texture-size 2048 --normal-map-strength 0.45 --normal-map-smooth 1 \
       --remove-small-islands-ratio 0.0015 \
       --report previews/pipeline/generated/heroes_refined/nelly/nelly_refined_hq_report.json

     python3 tools/blender-characters/autorig_character.py \
       --input previews/pipeline/generated/heroes_refined/nelly/nelly_refined_hq.glb \
       --template-rig previews/herois/nelly.glb \
       --output previews/pipeline/generated/heroes_refined/nelly/nelly_refined_rigged.glb \
       --archetype humanoid_hero --max-texture-size 2048 \
       --report previews/pipeline/generated/heroes_refined/nelly/nelly_refined_rig_report.json

     python3 tools/blender-characters/refine_character_face.py \
       --input previews/pipeline/generated/heroes_refined/nelly/nelly_refined_rigged.glb \
       --output previews/pipeline/generated/heroes_refined/nelly/nelly_refined_base.glb \
       --mode hero --normal-strength 0.45 \
       --report previews/pipeline/generated/heroes_refined/nelly/nelly_refined_face_report.json
     ```
2. **Inspeção visual inicial (Antes vs. Baseline):**
   - Crie `previews/pipeline/generated/heroes_refined/nelly/render_qa_nelly.py` usando Blender 5.3 (`CYCLES` em `CPU`) para renderizar:
     - Comparativo **Antes (`previews/herois/nelly.glb`) vs. Depois** em turnaround 4 ângulos (frente, 3/4, perfil, costas);
     - **Close-up do rosto** (frente + 3/4 esquerdo + 3/4 direito) centrado dinamicamente na cabeça;
     - **Encaixe real nas mãos** acoplando `previews/equipamentos/adaga.glb` em `RightHandSocket` e `previews/equipamentos/espada-curta.glb` em `LeftHandSocket`;
     - **Teste de deformação** em pose de caminhada para verificar a saia e o avental entre as pernas.
   - Inspecione visualmente os PNGs gerados junto com `references/cards/clean/survivors/black-plague/nelly.webp`.
3. **Melhorias manuais iterativas no Blender (`manual_refine_nelly.py`):**
   - Escreva e execute `previews/pipeline/generated/heroes_refined/nelly/manual_refine_nelly.py` em Blender 5.3 (`bpy`/`bmesh`/NumPy) para corrigir manualmente:
     - Delighting facial fino nos olhos, nariz e boca;
     - Limpeza de ilhas soltas, normais e costuras na saia/cabelo;
     - Suavização de pesos (weight paint programático) na saia/avental para transição limpa entre `Hips`, `LeftUpLeg` e `RightUpLeg` sem rasgar no meio;
     - Refino PBR seletivo (tecido fosco, couro/botas, pele suave);
     - Ajuste fino de `RightHandSocket` / `LeftHandSocket` se houver offset.
   - Salve em `previews/pipeline/generated/heroes_refined/nelly/nelly_refined_final.glb`, re-renderize o QA e itere até ficar limpo.
4. **Validação técnica e promoção:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

   python3 tools/blender-characters/audit_character.py \
     --input previews/pipeline/generated/heroes_refined/nelly/nelly_refined_final.glb \
     --archetype humanoid_hero

   cp previews/pipeline/generated/heroes_refined/nelly/nelly_refined_final.glb \
     previews/pipeline/generated/heroes_refined/nelly/nelly.glb

   python3 tools/blender-characters/extract_hand_caches.py \
     --heroes nelly \
     --heroes-dir previews/pipeline/generated/heroes_refined/nelly \
     --vert-cache /tmp/hero_hand_verts_nelly.json \
     --edge-cache /tmp/hero_hand_edges_nelly.json \
     --defs-cache /tmp/hero_15bone_defs_nelly.json \
     --equip-cache /tmp/equip_meshes_nelly.json

   mkdir -p previews/pipeline/backup_legacy_glbs/herois_pre_refine
   [ -f previews/pipeline/backup_legacy_glbs/herois_pre_refine/nelly.glb ] || cp previews/herois/nelly.glb previews/pipeline/backup_legacy_glbs/herois_pre_refine/nelly.glb
   cp previews/pipeline/generated/heroes_refined/nelly/nelly_refined_final.glb previews/herois/nelly.glb

   node --test apps/web/src/visual/equipment/tests/socketOrientation.test.ts
   python3 -m unittest discover -s tools/blender-characters/tests
   ```

## Critérios de Conclusão
- `previews/herois/nelly.glb` atualizado com altura `~1.75 m`, `<= 28.000` tris, 53 bones + 15 bones por mão, saia/avental sem weight-bleeding, rosto limpo e sockets alinhados.
- Relatórios JSON e PNGs de QA salvos em `previews/pipeline/generated/heroes_refined/nelly/`.
- Backup preservado em `previews/pipeline/backup_legacy_glbs/herois_pre_refine/nelly.glb`.
- Resumo final com métricas antes/depois, correções manuais aplicadas no Blender e status dos testes.
