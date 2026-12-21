# TASK_FLOORS_02_INTERIOR_TEXTURES — Upgrade das 4 Texturas PBR de Chão Interno

## Contexto

Leia `AGENTS.md` e `tools/floor-pipeline/README.md` antes de começar.
As referências visuais aprovadas estão salvas em:

- `references/floors/concept_interiors_sheet.jpg` (prancha 2×2 dos 4 pisos internos harmonizados)
- `references/floors/concept_isometric_preview.jpg` (prévia integrada com as paredes 3D)

Use um **git worktree dedicado** na branch `feat/floors-interior-textures`.
Não altere arquivos fora do escopo exclusivo deste agente e não toque em arquivos não relacionados.

## Contrato Compartilhado (Shared Contract)

Todas as 4 frentes de `FLOORS` seguem exatamente estes identificadores, caminhos e convenções:

1. **Base URL pública das estradas:** `/textures/floor/roads`
2. **6 IDs reservados de estrada modular (`RoadVariantId`):**
   - `road_cobble_straight` (`N | S`), `road_cobble_curve` (`E | S`), `road_cobble_tee` (`E | W | S`), `road_cobble_cross` (`N | E | S | W`), `road_cobble_to_dirt` (N pedra → S terra), `road_cobble_moss_alley` (`N | S`).
3. **4 variantes internas atualizadas por este agente (`1024×1024` seamless WebP):**
   - `building_wood_dark` — Tábuas de carvalho escuro envelhecido, cravos de ferro nas junções, veios bem marcados e leve poeira de cinza nos sulcos.
   - `building_wood_worn` — Tábuas de madeira castanho-quente (âmbar dessaturado), marcas de desgaste e finos fios de palha seca espalhados perto das juntas.
   - `building_stone_flagstone` — Lajes de pedra interior retangulares/irregulares, argamassa escura rebaixada, microfissuras e fuligem sutil nas bordas.
   - `vault_carved_slate` — Ardósia gótica escura esculpida com relevo geométrico sutil e moldura discreta em tijolo envelhecido marrom-avermelhado (casando com as paredes 3D).
4. **Camadas verticais 3D:**
   - Piso base: `Y = 0` (`FLOOR_SURFACE_Y`)
   - Camada de estradas interconectadas: `Y = 0.0015`
   - Decalques: `Y = 0.004` (`FLOOR_DECAL_Y`)
   - Transições / soleiras: `Y ∈ [0, 0.016]` (`<= FLOOR_TRANSITION_MAX_Y`)
   - Overlays de navegação: `Y >= 0.02` (`FLOOR_NAVIGATION_OVERLAY_MIN_Y`)

## Propriedade Exclusiva de Arquivos

**Permitido criar/editar:**

- `tools/floor-pipeline/internal/pbr/materials.go` (ajustar APENAS os 4 avaliadores internos listados acima)
- `tools/floor-pipeline/internal/pbr/materials_interior_test.go` (novo)
- `apps/web/public/textures/floor/building_wood_dark_albedo.webp`
- `apps/web/public/textures/floor/building_wood_dark_normal.webp`
- `apps/web/public/textures/floor/building_wood_dark_roughness.webp`
- `apps/web/public/textures/floor/building_wood_worn_albedo.webp`
- `apps/web/public/textures/floor/building_wood_worn_normal.webp`
- `apps/web/public/textures/floor/building_wood_worn_roughness.webp`
- `apps/web/public/textures/floor/building_stone_flagstone_albedo.webp`
- `apps/web/public/textures/floor/building_stone_flagstone_normal.webp`
- `apps/web/public/textures/floor/building_stone_flagstone_roughness.webp`
- `apps/web/public/textures/floor/vault_carved_slate_albedo.webp`
- `apps/web/public/textures/floor/vault_carved_slate_normal.webp`
- `apps/web/public/textures/floor/vault_carved_slate_roughness.webp`

**NÃO tocar em:**

- `tools/floor-pipeline/internal/pbr/roads.go` ou `cmd/roadgen/**` (Agente 1)
- `apps/web/public/textures/floor/roads/**` (Agente 1)
- `apps/web/public/textures/floor/manifest.json` (mantenha compatível com `floorgen validate`)
- `apps/web/src/visual/board/**` (Agentes 3 e 4)

## Requisitos Detalhados

1. Refine os 4 avaliadores em `tools/floor-pipeline/internal/pbr/materials.go` usando funções periódicas toroidais de `internal/noise` para fidelidade visual à prancha `references/floors/concept_interiors_sheet.jpg`:
   - `building_wood_dark`: adicionar cabeças de cravos metálicos (roughness menor no metal) nas extremidades das tábuas e contraste mais legível entre tábuas.
   - `building_wood_worn`: tom umber mais aconchegante (saturação contida `<= 0.28`), veios e arranhões sutis, pequenos trechos de palha seca.
   - `building_stone_flagstone`: lajes mais bem definidas (estilo ardósia medieval escura), sulcos de argamassa nítidos no normal map e variação tonal suave entre pedras.
   - `vault_carved_slate`: moldura de tijolo avermelhado envelhecido e padrão geométrico gótico gravado no centro com relevo no normal map.
2. Mantenha todas as invariantes de `tools/floor-pipeline/README.md`:
   - Resolução `1024×1024`, emenda toroidal `maxEdgeSeamDelta <= 12.0`.
   - `meanSaturation <= 0.28`, luminância intra-categoria consistente (`<= 0.06` entre variantes `building`).
   - Normal map OpenGL (`Z >= 180`).
3. Regenere em um diretório temporário e copie **apenas** os 12 arquivos `.webp` das 4 variantes internas deste agente (para não gerar diff em `street_*`, `corridor_*`, `exit_*` ou `manifest.json`).
4. Adicione testes de regressão em `tools/floor-pipeline/internal/pbr/materials_interior_test.go`.

## Verificação

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd tools/floor-pipeline
go test -v ./internal/pbr/...
go run ./cmd/floorgen generate --out /tmp/floor-regen --seed 20261219 --size 1024
# copie apenas os 12 .webp das 4 variantes internas para apps/web/public/textures/floor/
go run ./cmd/floorgen validate --dir ../../apps/web/public/textures/floor
```
