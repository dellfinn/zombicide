# Prompts de Execução Paralela — Refinamento Pós-IA dos 6 Heróis Principais

### Task 01 - Refinamento Pós-IA e Melhorias Manuais no Blender: Ann
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_01_ANN.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_01_ANN.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 01 (`ann`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/ann/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/ann.glb`, `previews/herois/ann.glb` e `/tmp/hero_*_ann.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando a altura exata de `1.76 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/ann.webp` e aplique melhorias manuais iterativas no Blender (`manual_refine_ann.py`) até eliminar sombras assadas, ruído, weight-bleeding e eventuais desalinhamentos de sockets.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_ann.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/ann.glb`. Não rode `git commit`.
````

### Task 02 - Refinamento Pós-IA e Melhorias Manuais no Blender: Baldric
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_02_BALDRIC.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_02_BALDRIC.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 02 (`baldric`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/baldric/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/baldric.glb`, `previews/herois/baldric.glb` e `/tmp/hero_*_baldric.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando a altura exata de `1.82 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/baldric.webp` e aplique melhorias manuais iterativas no Blender (`manual_refine_baldric.py`) até eliminar sombras sob sobrancelhas, weight-bleeding nas mangas/manto e eventuais desalinhamentos de sockets.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_baldric.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/baldric.glb`. Não rode `git commit`.
````

### Task 03 - Refinamento Pós-IA e Melhorias Manuais no Blender: Clovis
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_03_CLOVIS.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_03_CLOVIS.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 03 (`clovis`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/clovis/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/clovis.glb`, `previews/herois/clovis.glb` e `/tmp/hero_*_clovis.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando a altura exata de `1.88 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/clovis.webp` e aplique melhorias manuais iterativas no Blender (`manual_refine_clovis.py`) até eliminar sombras faciais, weight-bleeding na capa vermelha, melhorar PBR da armadura e validar sockets das mãos.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_clovis.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/clovis.glb`. Não rode `git commit`.
````

### Task 04 - Refinamento Pós-IA e Melhorias Manuais no Blender: Nelly
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_04_NELLY.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_04_NELLY.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 04 (`nelly`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/nelly/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/nelly.glb`, `previews/herois/nelly.glb` e `/tmp/hero_*_nelly.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando a altura exata de `1.75 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/nelly.webp` e aplique melhorias manuais iterativas no Blender (`manual_refine_nelly.py`) até eliminar sombras faciais pesadas, weight-bleeding na saia/avental e validar sockets das mãos.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_nelly.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/nelly.glb`. Não rode `git commit`.
````

### Task 05 - Refinamento Pós-IA e Melhorias Manuais no Blender: Samson
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_05_SAMSON.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_05_SAMSON.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 05 (`samson`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/samson/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/samson.glb`, `previews/herois/samson.glb` e `/tmp/hero_*_samson.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando estritamente a altura anã de `1.37 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/samson.webp` e `references/characters/ref_samson_concept.png`, e aplique melhorias manuais iterativas no Blender (`manual_refine_samson.py`) para recuperar órbitas oculares escuras, evitar weight-bleeding no avental e alinhar sockets nas manoplas pesadas.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_samson.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/samson.glb`. Não rode `git commit`.
````

### Task 06 - Refinamento Pós-IA e Melhorias Manuais no Blender: Silas
````markdown
Execute integralmente a tarefa descrita em `TASK_HERO_REFINE_06_SILAS.md` no repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Leia `AGENTS.md`, `tools/blender-characters/PIPELINE_SPEC.md` e `TASK_HERO_REFINE_06_SILAS.md` antes de qualquer edição.
2. Respeite estritamente a propriedade exclusiva de arquivos da Task 06 (`silas`): só crie/edite arquivos em `previews/pipeline/generated/heroes_refined/silas/**`, `previews/pipeline/backup_legacy_glbs/herois_pre_refine/silas.glb`, `previews/herois/silas.glb` e `/tmp/hero_*_silas.json`. Não toque nos outros 5 heróis, em scripts compartilhados (`tools/blender-characters/*.py`), nem em arquivos locais não commitados fora do escopo.
3. Execute as 3 etapas base preservando estritamente a altura élfica de `1.92 m`, gere renders de QA em Blender 5.3 (`CYCLES` em `CPU`), inspecione visualmente os PNGs contra `references/cards/clean/survivors/black-plague/silas.webp`, e aplique melhorias manuais iterativas no Blender (`manual_refine_silas.py`) — corrigindo obrigatoriamente o offset lateral (~8 cm) de `RightHandSocket`/`LeftHandSocket` em relação à palma, além de delighting facial e weight-bleeding na capa verde e bainha.
4. Valide com `audit_character.py`, `extract_hand_caches.py` (com caches isolados `/tmp/*_silas.json`), `socketOrientation.test.ts` e `tools/blender-characters/tests`, faça backup e promova `previews/herois/silas.glb`. Não rode `git commit`.
````
