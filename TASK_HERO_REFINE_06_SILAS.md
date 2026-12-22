# Task 06 — Refinamento Pós-IA, Melhorias Manuais no Blender e Validação: Silas (`silas`)

## Contexto
- Leia `AGENTS.md` e `tools/blender-characters/PIPELINE_SPEC.md` antes de começar.
- Os 6 heróis principais em `previews/herois/*.glb` ainda estão usando a exportação de 2026-12-21 (`*_3d_colab_rigged.glb`), **anterior** ao pipeline de refinamento pós-IA (`refine_post_ai.py`, commit `7dc4e126`).
- O trabalho foi dividido em **6 agentes paralelos** (1 por herói: `ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`). Sua missão exclusiva é executar o fluxo completo de refinamento, inspeção visual, **melhorias manuais no Blender 5.3** (`/Applications/Blender.app/Contents/MacOS/Blender`), validação técnica/visual e promoção segura do **Silas (`silas`)**.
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

## Propriedade Exclusiva de Arquivos (Task 06 — Silas)
- **Permitido criar/editar:**
  - `previews/pipeline/generated/heroes_refined/silas/**` (GLBs intermediários/finais, JSONs de relatório, script `manual_refine_silas.py`, script de QA `render_qa_silas.py`, PNGs de QA antes/depois)
  - `previews/pipeline/backup_legacy_glbs/herois_pre_refine/silas.glb`
  - `previews/herois/silas.glb`
  - `/tmp/hero_*_silas.json`
- **Proibido tocar:**
  - `previews/herois/{ann,baldric,clovis,nelly,samson}.glb`
  - `previews/pipeline/generated/heroes_refined/{ann,baldric,clovis,nelly,samson}/**`
  - `tools/blender-characters/*.py`, `tools/blender-equipment/**`, `apps/web/**`, `previews/equipamentos/**`, `previews/animacoes/**`, `previews/pipeline/pilot_manifest.json`

## Perfil Específico do Silas (`silas`)
- **Entrada bruta (Hunyuan3D Colab):** `previews/pipeline/generated/silas_3d_colab_raw.glb`
- **Template de rig canônico:** `previews/herois/silas.glb` (ou `previews/pipeline/backup_legacy_glbs/herois/silas.glb`)
- **Arte oficial de referência:** `references/cards/clean/survivors/black-plague/silas.webp`
- **Turntable legado para comparação (antes):** `previews/pipeline/generated/silas_3d_colab_turntable.png`
- **Altura canônica (`manifest.json`):** **`1.92 m`** (`character_scale_override: 1.02`) — **CRÍTICO:** proporção élfica alta; NÃO deixar escalar para `1.675 m`!
- **Pontos críticos de inspeção visual e correção manual para o Silas:**
  - **Offset lateral conhecido nos sockets de mão (`RightHandSocket`/`LeftHandSocket`):** no QA recente de equipamentos (`qa_handfit_silas.png`), os sockets das mãos do Silas apresentaram deslocamento lateral (~8 cm) em relação à palma real em pose de repouso. **Corrija obrigatoriamente** o alinhamento dos sockets/ossos da mão durante o passe manual no Blender e valide acoplando `arco-longo.glb` e `espada-curta.glb`!
  - Sombras escuras assadas no rosto élfico, preservação das orelhas pontudas e cabelo longo sem artefatos de decimação.
  - **Capa verde e bainha no quadril:** evitar weight-bleeding da capa sobre pernas/braços e impedir que a bainha distorça ao caminhar.
  - Diferenciação PBR manual entre tecido verde da capa (matte), couro/armadura leve élfica, pele suave e detalhes metálicos.

## Passo a Passo Obrigatório
1. **Baseline de 3 etapas preservando altura exata (`1.92 m`):**
   - **Atenção:** execute as 3 etapas diretamente com `--target-height 1.92` (crítico para preservar a altura élfica!):
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
     mkdir -p previews/pipeline/generated/heroes_refined/silas

     python3 tools/blender-characters/optimize_for_web.py \
       --input previews/pipeline/generated/silas_3d_colab_raw.glb \
       --output previews/pipeline/generated/heroes_refined/silas/silas_refined_hq.glb \
       --archetype humanoid_hero --target-height 1.92 --max-tris 28000 \
       --max-texture-size 2048 --normal-map-strength 0.45 --normal-map-smooth 1 \
       --remove-small-islands-ratio 0.0015 \
       --report previews/pipeline/generated/heroes_refined/silas/silas_refined_hq_report.json

     python3 tools/blender-characters/autorig_character.py \
       --input previews/pipeline/generated/heroes_refined/silas/silas_refined_hq.glb \
       --template-rig previews/herois/silas.glb \
       --output previews/pipeline/generated/heroes_refined/silas/silas_refined_rigged.glb \
       --archetype humanoid_hero --max-texture-size 2048 \
       --report previews/pipeline/generated/heroes_refined/silas/silas_refined_rig_report.json

     python3 tools/blender-characters/refine_character_face.py \
       --input previews/pipeline/generated/heroes_refined/silas/silas_refined_rigged.glb \
       --output previews/pipeline/generated/heroes_refined/silas/silas_refined_base.glb \
       --mode hero --normal-strength 0.45 \
       --report previews/pipeline/generated/heroes_refined/silas/silas_refined_face_report.json
     ```
2. **Inspeção visual inicial (Antes vs. Baseline):**
   - Crie `previews/pipeline/generated/heroes_refined/silas/render_qa_silas.py` usando Blender 5.3 (`CYCLES` em `CPU`) para renderizar:
     - Comparativo **Antes (`previews/herois/silas.glb`) vs. Depois** em turnaround 4 ângulos (frente, 3/4, perfil, costas);
     - **Close-up do rosto** (frente + 3/4 esquerdo + 3/4 direito) centrado dinamicamente na cabeça (verificando olhos, orelhas pontudas e cabelo);
     - **Encaixe real nas mãos** acoplando `previews/equipamentos/espada-curta.glb` em `RightHandSocket` e `previews/equipamentos/arco-longo.glb` em `LeftHandSocket` (com close-up das mãos para confirmar eliminação do offset de ~8 cm);
     - **Teste de deformação** em pose de caminhada e arco/ataque para detectar weight-bleeding na capa verde e bainha.
   - Inspecione visualmente os PNGs gerados junto com `references/cards/clean/survivors/black-plague/silas.webp`.
3. **Melhorias manuais iterativas no Blender (`manual_refine_silas.py`):**
   - Escreva e execute `previews/pipeline/generated/heroes_refined/silas/manual_refine_silas.py` em Blender 5.3 (`bpy`/`bmesh`/NumPy) para corrigir manualmente:
     - **Alinhamento exato de `RightHandSocket` e `LeftHandSocket`** (e ossos `RightHand`/`LeftHand` se necessário) exatamente no centro da palma da malha real do Silas;
     - Delighting facial fino mantendo o rosto élfico limpo e nítido;
     - Limpeza de ilhas soltas, normais e costuras na capa/cabelo;
     - Weight paint programático na capa verde e bainha para eliminar puxões com pernas/braços;
     - Refino PBR seletivo (capa fosca, couro élfico, metais, pele).
   - Salve em `previews/pipeline/generated/heroes_refined/silas/silas_refined_final.glb`, re-renderize o QA e itere até ficar limpo.
4. **Validação técnica e promoção:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

   python3 tools/blender-characters/audit_character.py \
     --input previews/pipeline/generated/heroes_refined/silas/silas_refined_final.glb \
     --archetype humanoid_hero

   cp previews/pipeline/generated/heroes_refined/silas/silas_refined_final.glb \
     previews/pipeline/generated/heroes_refined/silas/silas.glb

   python3 tools/blender-characters/extract_hand_caches.py \
     --heroes silas \
     --heroes-dir previews/pipeline/generated/heroes_refined/silas \
     --vert-cache /tmp/hero_hand_verts_silas.json \
     --edge-cache /tmp/hero_hand_edges_silas.json \
     --defs-cache /tmp/hero_15bone_defs_silas.json \
     --equip-cache /tmp/equip_meshes_silas.json

   mkdir -p previews/pipeline/backup_legacy_glbs/herois_pre_refine
   [ -f previews/pipeline/backup_legacy_glbs/herois_pre_refine/silas.glb ] || cp previews/herois/silas.glb previews/pipeline/backup_legacy_glbs/herois_pre_refine/silas.glb
   cp previews/pipeline/generated/heroes_refined/silas/silas_refined_final.glb previews/herois/silas.glb

   node --test apps/web/src/visual/equipment/tests/socketOrientation.test.ts
   python3 -m unittest discover -s tools/blender-characters/tests
   ```

## Critérios de Conclusão
- `previews/herois/silas.glb` atualizado com altura exata `~1.92 m`, `<= 28.000` tris, 53 bones + 15 bones por mão, offset lateral de `RightHandSocket`/`LeftHandSocket` eliminado, capa/bainha sem weight-bleeding e rosto limpo.
- Relatórios JSON e PNGs de QA salvos em `previews/pipeline/generated/heroes_refined/silas/`.
- Backup preservado em `previews/pipeline/backup_legacy_glbs/herois_pre_refine/silas.glb`.
- Resumo final com métricas antes/depois, correções manuais aplicadas no Blender e status dos testes.
