# TASK_FLOORS_01_ROAD_TEXTURES — 6 Texturas PBR de Estradas Interconectáveis

## Contexto

Leia `AGENTS.md` e `tools/floor-pipeline/README.md` antes de começar.
As referências visuais aprovadas estão salvas em:

- `references/floors/concept_roads_sheet.jpg` (prancha 3×2 das 6 estradas modulares)
- `references/floors/concept_isometric_preview.jpg` (prévia integrada com as paredes 3D)

Use um **git worktree dedicado** na branch `feat/floors-road-textures`.
Não altere arquivos fora do escopo exclusivo deste agente e não toque em arquivos não relacionados.

## Contrato Compartilhado (Shared Contract)

Todas as 4 frentes de `FLOORS` seguem exatamente estes identificadores, caminhos e convenções:

1. **Base URL pública das estradas:** `/textures/floor/roads`
2. **6 IDs reservados de estrada modular (`RoadVariantId`):**
   - `road_cobble_straight` — Rua reta de paralelepípedos com meio-fio em ambos os lados (conectores em **Norte e Sul**, eixo vertical `N | S`).
   - `road_cobble_curve` — Curva 90° de paralelepípedos com meio-fio interno/externo (conectores em **Leste e Sul**, `E | S`).
   - `road_cobble_tee` — Junção em T de paralelepípedos (conectores em **Leste, Oeste e Sul**, `E | W | S`).
   - `road_cobble_cross` — Cruzamento 4 vias com grade/bueiro central de ferro fundido (conectores em **Norte, Leste, Sul e Oeste**, `N | E | S | W`).
   - `road_cobble_to_dirt` — Transição suave de paralelepípedos (Norte) para estrada de terra batida com marcas de carroça e pequenas poças (Sul).
   - `road_cobble_moss_alley` — Beco reto de paralelepípedos rachados com musgo nas bordas e folhas secas (conectores em **Norte e Sul**, `N | S`).
3. **Arquivos PBR por variante (`1024×1024` WebP, sRGB para albedo, linear para normal/roughness):**
   - `/textures/floor/roads/<id>_albedo.webp`
   - `/textures/floor/roads/<id>_normal.webp`
   - `/textures/floor/roads/<id>_roughness.webp`
4. **Manifesto separado (evita conflito com `manifest.json`):**
   - `/textures/floor/roads/roads_manifest.json`
5. **Convenção de orientação das bordas de conexão:**
   - Largura do leito de paralelepípedos e posição dos meios-fios devem ser **idênticas** nas bordas conectáveis (`u` ou `v` centrados em `0.5`) para encaixe contínuo entre reta, curva, T, cruzamento e transição para terra.
6. **Camadas verticais 3D:**
   - Piso base: `Y = 0` (`FLOOR_SURFACE_Y`)
   - Camada de estradas interconectadas: `Y = 0.0015` (acima da base e abaixo dos decalques)
   - Decalques: `Y = 0.004` (`FLOOR_DECAL_Y`)
   - Transições / soleiras: `Y ∈ [0, 0.016]` (`<= FLOOR_TRANSITION_MAX_Y`)
   - Overlays de navegação: `Y >= 0.02` (`FLOOR_NAVIGATION_OVERLAY_MIN_Y`)

## Propriedade Exclusiva de Arquivos

**Permitido criar/editar:**

- `tools/floor-pipeline/internal/pbr/roads.go` (novo)
- `tools/floor-pipeline/internal/pbr/roads_test.go` (novo)
- `tools/floor-pipeline/cmd/roadgen/main.go` (novo CLI independente)
- `apps/web/public/textures/floor/roads/**` (18 arquivos `.webp` + `roads_manifest.json`)

**NÃO tocar em:**

- `tools/floor-pipeline/internal/pbr/materials.go` (Agente 2)
- `tools/floor-pipeline/internal/manifest/manifest.go`
- `apps/web/public/textures/floor/*.webp` ou `manifest.json` (Agente 2)
- `apps/web/src/visual/board/**` (Agentes 3 e 4)

## Requisitos Detalhados

1. Implemente os 6 avaliadores procedurais determinísticos em `tools/floor-pipeline/internal/pbr/roads.go`, usando apenas funções periódicas/determinísticas já disponíveis em `tools/floor-pipeline/internal/noise`:
   - Mesma escala de paralelepípedos e mesma faixa de meio-fio de pedra ardósia nas 4 bordas conectáveis.
   - Paleta escura medieval/gótica compatível com `BoardLighting`: luminância média entre `0.21` e `0.30`, saturação média `<= 0.24`.
   - `road_cobble_cross` com grade circular/quadrada de ferro fundido centralizada em `(0.5, 0.5)`.
   - `road_cobble_to_dirt` transicionando de pedra (`v < 0.45`) para terra batida com trilhos de carroça e pequenas poças mais reflexivas (roughness reduzido nas poças).
   - `road_cobble_moss_alley` com musgo verde-oliva dessaturado e folhas secas discretas junto aos meios-fios.
   - Normal maps OpenGL/Three.js (`Z >= 180` médio).
2. Implemente o CLI `tools/floor-pipeline/cmd/roadgen/main.go` com subcomandos:
   - `generate --out ../../apps/web/public/textures/floor/roads --seed 20261220 --size 1024`
   - `validate --dir ../../apps/web/public/textures/floor/roads`
3. Gere os 18 arquivos `.webp` e o `roads_manifest.json` em `apps/web/public/textures/floor/roads/`.
4. Escreva testes em `tools/floor-pipeline/internal/pbr/roads_test.go` validando:
   - Continuidade de borda nas conexões compatíveis (`road_cobble_straight` N↔S, `road_cobble_curve` E↔S com straight/tee, `road_cobble_cross` nas 4 direções).
   - Luminância média e saturação dentro da faixa alvo.
   - Canal Z médio do normal map `>= 180`.
   - Determinismo (mesma seed produz pixels idênticos).

## Verificação

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd tools/floor-pipeline
go test -v ./internal/pbr/...
go run ./cmd/roadgen generate --out ../../apps/web/public/textures/floor/roads --seed 20261220 --size 1024
go run ./cmd/roadgen validate --dir ../../apps/web/public/textures/floor/roads
```
