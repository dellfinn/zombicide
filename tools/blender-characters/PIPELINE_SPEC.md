# Pipeline Padronizado de Personagens e Zumbis 3D (Zombicide)

Especificação oficial do fluxo de criação, texturização, rigging, animação e auditoria visual de personagens e inimigos 3D em Blender 5.3 + `ffmpeg` + Three.js (`Debug Studio 3D`).

Este pipeline segue a mesma arquitetura verificável de `tools/blender-outskirts/`, adaptada para malhas orgânicas com esqueleto, *sockets* de equipamentos e detecção automatizada de artefatos de animação.

## Regra de Iteração Obrigatória (5 a 10 iterações)

- **Mínimo:** `5` iterações de verificação/refinamento quando o modelo ou clipe ainda está sendo construído ou calibrado.
- **Máximo:** `10` iterações por etapa crítica antes de escalar bloqueios estruturais ao usuário.
- Cada iteração gera artefatos numerados (`iter_01` ... `iter_10`) com:
  1. Prancha visual lado a lado contra a arte de referência (`_compare.png`).
  2. JSON de métricas quantitativas (`_metrics.json`).
  3. Diagnóstico objetivo (`PASS`, `WARN` ou `FAIL`) para cada gate.

## As 8 Etapas do Processo (0 a 7)

| Etapa | Nome | Skill correspondente | Gate de verificação obrigatória |
| --- | --- | --- | --- |
| **0** | Matriz de Ações & Arquétipo | `zombicide-char-01-spec-and-turnaround` | `archetypes.json`: arquétipo válido, lista de ações compartilhadas vs. exclusivas, *sockets* e orçamento de triângulos. |
| **1** | Concept Art & Turnaround | `zombicide-char-01-spec-and-turnaround` | Imagem de referência salva em `references/characters/` e `previews/pipeline/references/`, paleta alvo extraída e proporções A-pose documentadas. |
| **2** | Blockout de Silhueta | `zombicide-char-02-silhouette-blockout` | Renders ortográficos (Frente, Perfil, Costas, 3/4, Isométrica) em A-pose + checagem de altura e proporção da bounding box. |
| **3** | Detalhes, Topologia & UVs | `zombicide-char-03-detail-and-topology` | Roupagem, rosto, armas separadas em *sockets*, orçamento de triângulos, malha limpa e `UVMap` + `UVMap_AO`. |
| **4** | Bloqueio de Cores (Paleta) | `zombicide-char-04-lookdev-and-textures` | Paleta medieval dessaturada (`character_style_kit.py`) validada com comparação RGB/luminância/saturação **mascarada no primeiro plano** (`compare_character.py`). |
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

- **Samson (Pipeline QA):** `http://localhost:5173/debug/studio?modelo=samson&aba=pipeline`
- **Abominação (Pipeline QA):** `http://localhost:5173/debug/studio?modelo=abominacao&aba=pipeline`
- **Inspetor 3D padrão:** `http://localhost:5173/debug/studio?modelo=samson`
