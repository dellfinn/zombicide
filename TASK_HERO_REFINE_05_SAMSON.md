# Task 05 — Refinamento Pós-IA, Melhorias Manuais no Blender e Validação: Samson (`samson`)

## Contexto
- Leia `AGENTS.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Os 6 heróis principais em `previews/herois/*.glb` ainda estão usando a exportação de 2026-12-21 (`*_3d_colab_rigged.glb`), **anterior** ao pipeline de refinamento pós-IA (`refine_post_ai.py`, commit `7dc4e126`).
- O trabalho foi dividido em **6 agentes paralelos** (1 por herói: `ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`). Sua missão exclusiva é executar o fluxo completo de refinamento, inspeção visual, **melhorias manuais no Blender 5.3** (`/Applications/Blender.app/Contents/MacOS/Blender`), validação técnica/visual e promoção segura do **Samson (`samson`)**.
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

## Propriedade Exclusiva de Arquivos (Task 05 — Samson)
- **Permitido criar/editar:**
  - `previews/pipeline/generated/heroes_refined/samson/**` (GLBs intermediários/finais, JSONs de relatório, script `manual_refine_samson.py`, script de QA `render_qa_samson.py`, PNGs de QA antes/depois)
  - `previews/pipeline/backup_legacy_glbs/herois_pre_refine/samson.glb`
  - `previews/herois/samson.glb`
  - `/tmp/hero_*_samson.json`
- **Proibido tocar:**
  - `previews/herois/{ann,baldric,clovis,nelly,silas}.glb`
  - `previews/pipeline/generated/heroes_refined/{ann,baldric,clovis,nelly,silas}/**`
  - `tools/blender-characters/*.py`, `tools/blender-equipment/**`, `apps/web/**`, `previews/equipamentos/**`, `previews/animacoes/**`, `previews/pipeline/pilot_manifest.json`

## Perfil Específico do Samson (`samson`)
- **Entrada bruta (Hunyuan3D Colab):** `previews/pipeline/generated/samson_3d_colab_raw.glb`
- **Template de rig canônico:** `previews/herois/samson.glb` (ou `previews/pipeline/backup_legacy_glbs/herois/samson.glb`)
- **Arte oficial de referência:** `references/cards/clean/survivors/black-plague/samson.webp` e `references/characters/ref_samson_concept.png`
- **Turntable legado para comparação (antes):** `previews/pipeline/generated/samson_3d_colab_turntable.png`
- **Altura canônica (`manifest.json`):** **`1.37 m`** (`character_scale_override: 0.78`) — **CRÍTICO:** proporção anã compacta; NÃO deixar escalar para `1.675 m`!
- **Pontos críticos de inspeção visual e correção manual para o Samson:**
  - **Órbitas oculares muito escuras/esmagadas** no modelo atual — requer atenção especial no delighting facial e inspeção de close-up.
  - **Proporção anã compacta (`1.37 m`):** verificar se o `autorig_character.py` mantém ombros largos, quadris/joelhos e cabeça corretamente alinhados à silhueta anã (sem alongar ossos fora do corpo).
  - **Luvas/manoplas pesadas de couro:** conferir com cuidado o rig de 15 bones por mão e o encaixe de `RightHandSocket` / `LeftHandSocket` com armas pesadas (`previews/equipamentos/machado.glb` e `previews/equipamentos/martelo.glb`).
  - Avental de ferreiro e cinto com ferramentas: evitar weight-bleeding nas pernas durante caminhada e ataque.

## Passo a Passo Obrigatório
1. **Baseline de 3 etapas preservando altura exata (`1.37 m`):**
   - **Atenção:** execute as 3 etapas diretamente com `--target-height 1.37` (crítico para não perder a altura anã!):
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
     mkdir -p previews/pipeline/generated/heroes_refined/samson

     python3 tools/blender-characters/optimize_for_web.py \
       --input previews/pipeline/generated/samson_3d_colab_raw.glb \
       --output previews/pipeline/generated/heroes_refined/samson/samson_refined_hq.glb \
       --archetype humanoid_hero --target-height 1.37 --max-tris 28000 \
       --max-texture-size 2048 --normal-map-strength 0.45 --normal-map-smooth 1 \
       --remove-small-islands-ratio 0.0015 \
       --report previews/pipeline/generated/heroes_refined/samson/samson_refined_hq_report.json

     python3 tools/blender-characters/autorig_character.py \
       --input previews/pipeline/generated/heroes_refined/samson/samson_refined_hq.glb \
       --template-rig previews/herois/samson.glb \
       --output previews/pipeline/generated/heroes_refined/samson/samson_refined_rigged.glb \
       --archetype humanoid_hero --max-texture-size 2048 \
       --report previews/pipeline/generated/heroes_refined/samson/samson_refined_rig_report.json

     python3 tools/blender-characters/refine_character_face.py \
       --input previews/pipeline/generated/heroes_refined/samson/samson_refined_rigged.glb \
       --output previews/pipeline/generated/heroes_refined/samson/samson_refined_base.glb \
       --mode hero --normal-strength 0.45 \
       --report previews/pipeline/generated/heroes_refined/samson/samson_refined_face_report.json
     ```
2. **Inspeção visual inicial (Antes vs. Baseline):**
   - Crie `previews/pipeline/generated/heroes_refined/samson/render_qa_samson.py` usando Blender 5.3 (`CYCLES` em `CPU`) para renderizar:
     - Comparativo **Antes (`previews/herois/samson.glb`) vs. Depois** em turnaround 4 ângulos (frente, 3/4, perfil, costas);
     - **Close-up do rosto** (frente + 3/4 esquerdo + 3/4 direito) centrado dinamicamente na cabeça;
     - **Encaixe real nas mãos** acoplando `previews/equipamentos/martelo.glb` em `RightHandSocket` e `previews/equipamentos/machado.glb` em `LeftHandSocket`;
     - **Teste de deformação** em pose de caminhada e ataque pesado para validar proporção anã, avental de ferreiro e manoplas.
   - Inspecione visualmente os PNGs gerados junto com `references/cards/clean/survivors/black-plague/samson.webp` e `references/characters/ref_samson_concept.png`.
3. **Melhorias manuais iterativas no Blender (`manual_refine_samson.py`):**
   - Escreva e execute `previews/pipeline/generated/heroes_refined/samson/manual_refine_samson.py` em Blender 5.3 (`bpy`/`bmesh`/NumPy) para corrigir manualmente:
     - Levantamento fino das órbitas oculares muito escuras preservando a expressão carrancuda e a barba;
     - Limpeza de ilhas soltas, normais e eventuais artefatos nas manoplas/avental;
     - Ajuste de pesos no avental de ferreiro e ombros largos;
     - Refino PBR seletivo (couro das luvas/avental, fivelas metálicas, pele);
     - Verificação/ajuste fino de `RightHandSocket` e `LeftHandSocket` dentro das manoplas grossas.
   - Salve em `previews/pipeline/generated/heroes_refined/samson/samson_refined_final.glb`, re-renderize o QA e itere até ficar limpo.
4. **Validação técnica e promoção:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

   python3 tools/blender-characters/audit_character.py \
     --input previews/pipeline/generated/heroes_refined/samson/samson_refined_final.glb \
     --archetype humanoid_hero

   cp previews/pipeline/generated/heroes_refined/samson/samson_refined_final.glb \
     previews/pipeline/generated/heroes_refined/samson/samson.glb

   python3 tools/blender-characters/extract_hand_caches.py \
     --heroes samson \
     --heroes-dir previews/pipeline/generated/heroes_refined/samson \
     --vert-cache /tmp/hero_hand_verts_samson.json \
     --edge-cache /tmp/hero_hand_edges_samson.json \
     --defs-cache /tmp/hero_15bone_defs_samson.json \
     --equip-cache /tmp/equip_meshes_samson.json

   mkdir -p previews/pipeline/backup_legacy_glbs/herois_pre_refine
   [ -f previews/pipeline/backup_legacy_glbs/herois_pre_refine/samson.glb ] || cp previews/herois/samson.glb previews/pipeline/backup_legacy_glbs/herois_pre_refine/samson.glb
   cp previews/pipeline/generated/heroes_refined/samson/samson_refined_final.glb previews/herois/samson.glb

   node --test apps/web/src/visual/equipment/tests/socketOrientation.test.ts
   python3 -m unittest discover -s tools/blender-characters/tests
   ```

## Critérios de Conclusão
- `previews/herois/samson.glb` atualizado com altura exata `~1.37 m`, `<= 28.000` tris, 53 bones + 15 bones por mão, órbitas faciais recuperadas, manoplas e sockets alinhados.
- Relatórios JSON e PNGs de QA salvos em `previews/pipeline/generated/heroes_refined/samson/`.
- Backup preservado em `previews/pipeline/backup_legacy_glbs/herois_pre_refine/samson.glb`.
- Resumo final com métricas antes/depois, correções manuais aplicadas no Blender e status dos testes.
