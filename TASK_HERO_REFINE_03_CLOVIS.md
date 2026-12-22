# Task 03 — Refinamento Pós-IA, Melhorias Manuais no Blender e Validação: Clovis (`clovis`)

## Contexto
- Leia `AGENTS.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Os 6 heróis principais em `previews/herois/*.glb` ainda estão usando a exportação de 2026-12-21 (`*_3d_colab_rigged.glb`), **anterior** ao pipeline de refinamento pós-IA (`refine_post_ai.py`, commit `7dc4e126`).
- O trabalho foi dividido em **6 agentes paralelos** (1 por herói: `ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`). Sua missão exclusiva é executar o fluxo completo de refinamento, inspeção visual, **melhorias manuais no Blender 5.3** (`/Applications/Blender.app/Contents/MacOS/Blender`), validação técnica/visual e promoção segura do **Clovis (`clovis`)**.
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

## Propriedade Exclusiva de Arquivos (Task 03 — Clovis)
- **Permitido criar/editar:**
  - `previews/pipeline/generated/heroes_refined/clovis/**` (GLBs intermediários/finais, JSONs de relatório, script `manual_refine_clovis.py`, script de QA `render_qa_clovis.py`, PNGs de QA antes/depois)
  - `previews/pipeline/backup_legacy_glbs/herois_pre_refine/clovis.glb`
  - `previews/herois/clovis.glb`
  - `/tmp/hero_*_clovis.json`
- **Proibido tocar:**
  - `previews/herois/{ann,baldric,nelly,samson,silas}.glb`
  - `previews/pipeline/generated/heroes_refined/{ann,baldric,nelly,samson,silas}/**`
  - `tools/blender-characters/*.py`, `tools/blender-equipment/**`, `apps/web/**`, `previews/equipamentos/**`, `previews/animacoes/**`, `previews/pipeline/pilot_manifest.json`

## Perfil Específico do Clovis (`clovis`)
- **Entrada bruta (Hunyuan3D Colab):** `previews/pipeline/generated/clovis_3d_colab_raw.glb`
- **Template de rig canônico:** `previews/herois/clovis.glb` (ou `previews/pipeline/backup_legacy_glbs/herois/clovis.glb`)
- **Arte oficial de referência:** `references/cards/clean/survivors/black-plague/clovis.webp`
- **Turntable legado para comparação (antes):** `previews/pipeline/generated/clovis_3d_colab_turntable.png`
- **Altura canônica (`manifest.json`):** **`1.88 m`** (`character_scale_override: 1.0`)
- **Pontos críticos de inspeção visual e correção manual para o Clovis:**
  - Sombras escuras assadas nas órbitas dos olhos e laterais do nariz acima da barba ruiva.
  - **Capa vermelha comprida nas costas:** alto risco de weight-bleeding puxando pernas/quadris ou rasgando nos ombros durante caminhada e ataque com espada.
  - Armadura de placas/peitoral metálico e ombreiras: garantir contraste PBR real (aço com metallic/roughness adequados vs. capa vermelha fosca e pele facial suave).
  - Alinhamento de `RightHandSocket` e `LeftHandSocket` na palma das mãos (testar com `previews/equipamentos/espada-longa.glb` e `previews/equipamentos/escudo.glb`).

## Passo a Passo Obrigatório
1. **Baseline de 3 etapas preservando altura exata (`1.88 m`):**
   - **Atenção:** execute as 3 etapas diretamente com `--target-height 1.88`:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
     mkdir -p previews/pipeline/generated/heroes_refined/clovis

     python3 tools/blender-characters/optimize_for_web.py \
       --input previews/pipeline/generated/clovis_3d_colab_raw.glb \
       --output previews/pipeline/generated/heroes_refined/clovis/clovis_refined_hq.glb \
       --archetype humanoid_hero --target-height 1.88 --max-tris 28000 \
       --max-texture-size 2048 --normal-map-strength 0.45 --normal-map-smooth 1 \
       --remove-small-islands-ratio 0.0015 \
       --report previews/pipeline/generated/heroes_refined/clovis/clovis_refined_hq_report.json

     python3 tools/blender-characters/autorig_character.py \
       --input previews/pipeline/generated/heroes_refined/clovis/clovis_refined_hq.glb \
       --template-rig previews/herois/clovis.glb \
       --output previews/pipeline/generated/heroes_refined/clovis/clovis_refined_rigged.glb \
       --archetype humanoid_hero --max-texture-size 2048 \
       --report previews/pipeline/generated/heroes_refined/clovis/clovis_refined_rig_report.json

     python3 tools/blender-characters/refine_character_face.py \
       --input previews/pipeline/generated/heroes_refined/clovis/clovis_refined_rigged.glb \
       --output previews/pipeline/generated/heroes_refined/clovis/clovis_refined_base.glb \
       --mode hero --normal-strength 0.45 \
       --report previews/pipeline/generated/heroes_refined/clovis/clovis_refined_face_report.json
     ```
2. **Inspeção visual inicial (Antes vs. Baseline):**
   - Crie `previews/pipeline/generated/heroes_refined/clovis/render_qa_clovis.py` usando Blender 5.3 (`CYCLES` em `CPU`) para renderizar:
     - Comparativo **Antes (`previews/herois/clovis.glb`) vs. Depois** em turnaround 4 ângulos (frente, 3/4, perfil, costas);
     - **Close-up do rosto** (frente + 3/4 esquerdo + 3/4 direito) centrado dinamicamente na cabeça;
     - **Encaixe real nas mãos** acoplando `previews/equipamentos/espada-longa.glb` em `RightHandSocket` e `previews/equipamentos/escudo.glb` em `LeftHandSocket`;
     - **Teste de deformação** em pose de caminhada e ataque com espada para detectar weight-bleeding na capa vermelha e ombreiras.
   - Inspecione visualmente os PNGs gerados junto com `references/cards/clean/survivors/black-plague/clovis.webp`.
3. **Melhorias manuais iterativas no Blender (`manual_refine_clovis.py`):**
   - Escreva e execute `previews/pipeline/generated/heroes_refined/clovis/manual_refine_clovis.py` em Blender 5.3 (`bpy`/`bmesh`/NumPy) para corrigir manualmente:
     - Delighting facial fino nas órbitas e nariz mantendo o tom da barba ruiva;
     - Limpeza de ilhas soltas, costuras e normais na borda da capa e armadura;
     - Weight paint programático na capa vermelha para que ela acompanhe a coluna (`Spine`/`Spine1`/`Spine2`) sem colar nas pernas ou braços;
     - Refino PBR seletivo (aço da armadura vs. capa vermelha fosca vs. pele);
     - Ajuste fino de `RightHandSocket` / `LeftHandSocket` se houver deslocamento.
   - Salve em `previews/pipeline/generated/heroes_refined/clovis/clovis_refined_final.glb`, re-renderize o QA e itere até ficar limpo.
4. **Validação técnica e promoção:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

   python3 tools/blender-characters/audit_character.py \
     --input previews/pipeline/generated/heroes_refined/clovis/clovis_refined_final.glb \
     --archetype humanoid_hero

   cp previews/pipeline/generated/heroes_refined/clovis/clovis_refined_final.glb \
     previews/pipeline/generated/heroes_refined/clovis/clovis.glb

   python3 tools/blender-characters/extract_hand_caches.py \
     --heroes clovis \
     --heroes-dir previews/pipeline/generated/heroes_refined/clovis \
     --vert-cache /tmp/hero_hand_verts_clovis.json \
     --edge-cache /tmp/hero_hand_edges_clovis.json \
     --defs-cache /tmp/hero_15bone_defs_clovis.json \
     --equip-cache /tmp/equip_meshes_clovis.json

   mkdir -p previews/pipeline/backup_legacy_glbs/herois_pre_refine
   [ -f previews/pipeline/backup_legacy_glbs/herois_pre_refine/clovis.glb ] || cp previews/herois/clovis.glb previews/pipeline/backup_legacy_glbs/herois_pre_refine/clovis.glb
   cp previews/pipeline/generated/heroes_refined/clovis/clovis_refined_final.glb previews/herois/clovis.glb

   node --test apps/web/src/visual/equipment/tests/socketOrientation.test.ts
   python3 -m unittest discover -s tools/blender-characters/tests
   ```

## Critérios de Conclusão
- `previews/herois/clovis.glb` atualizado com altura `~1.88 m`, `<= 28.000` tris, 53 bones + 15 bones por mão, capa sem weight-bleeding, armadura com PBR definido, rosto limpo e sockets alinhados.
- Relatórios JSON e PNGs de QA salvos em `previews/pipeline/generated/heroes_refined/clovis/`.
- Backup preservado em `previews/pipeline/backup_legacy_glbs/herois_pre_refine/clovis.glb`.
- Resumo final com métricas antes/depois, correções manuais aplicadas no Blender e status dos testes.
